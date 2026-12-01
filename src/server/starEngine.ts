import { db } from '../db/index.ts';
import {
  users,
  starHistory,
  badges,
  userBadges,
  notifications,
  gameParticipants,
  type NotificationPrefs,
  defaultNotificationPrefs,
} from '../db/schema.ts';
import { and, eq, sql } from 'drizzle-orm';
import { realtimeHub } from './realtimeHub.ts';

export function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(xp / 300) + 1);
}

export async function createNotificationIfEnabled(params: {
  userId: number;
  type: keyof NotificationPrefs;
  title: string;
  body: string;
  linkTarget?: string;
}) {
  try {
    const [target] = await db
      .select({ id: users.id, notificationPrefs: users.notificationPrefs, status: users.status })
      .from(users)
      .where(eq(users.id, params.userId));

    if (!target || target.status !== 'approved') return null;

    const prefs = { ...defaultNotificationPrefs, ...(target.notificationPrefs || {}) };
    if (!prefs[params.type]) return null;

    const [inserted] = await db
      .insert(notifications)
      .values({
        userId: params.userId,
        type: params.type,
        title: params.title,
        body: params.body,
        linkTarget: params.linkTarget || null,
      })
      .returning();

    realtimeHub.sendToUser(params.userId, 'notification:new', inserted);
    return inserted;
  } catch (err) {
    console.error('Notification insert failed:', err);
    return null;
  }
}

export async function awardCompletionStar(params: {
  userId: number;
  activityName: string;
  activityType: 'individual_game' | 'duo_game' | 'group_game' | 'activity' | 'challenge';
  referenceUid: string;
}) {
  try {
    const outcome = await db.transaction(async (tx) => {
      // Atomic idempotent insert guarded by unique index (userId, referenceUid)
      const inserted = await tx
        .insert(starHistory)
        .values({
          userId: params.userId,
          activityName: params.activityName,
          activityType: params.activityType,
          referenceUid: params.referenceUid,
          completionConfirmed: true,
          starsDelta: 1,
          isRevoked: false,
        })
        .onConflictDoNothing({
          target: [starHistory.userId, starHistory.referenceUid],
        })
        .returning();

      if (inserted.length === 0) {
        return { awarded: false, reason: 'already_awarded' as const };
      }

      // Recalculate total active stars cleanly from ledger
      const [sumRow] = await tx
        .select({
          totalStars: sql<number>`COALESCE(SUM(CASE WHEN ${starHistory.isRevoked} = false THEN ${starHistory.starsDelta} ELSE 0 END), 0)::int`,
        })
        .from(starHistory)
        .where(eq(starHistory.userId, params.userId));

      const [userRow] = await tx.select().from(users).where(eq(users.id, params.userId));
      const newStars = Math.max(0, Number(sumRow?.totalStars ?? 0));
      const newXp = (userRow?.xp ?? 0) + 100;
      const newLevel = computeLevelFromXp(newXp);

      await tx
        .update(users)
        .set({
          starsCount: newStars,
          xp: newXp,
          level: newLevel,
          lastActiveAt: new Date(),
        })
        .where(eq(users.id, params.userId));

      // Evaluate automatic badge unlocks
      const allBadges = await tx.select().from(badges);
      const existingUserBadges = await tx
        .select({ badgeId: userBadges.badgeId })
        .from(userBadges)
        .where(eq(userBadges.userId, params.userId));
      const ownedSet = new Set(existingUserBadges.map((b) => b.badgeId));

      const completedRows = await tx
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(gameParticipants)
        .where(and(eq(gameParticipants.userId, params.userId), eq(gameParticipants.status, 'completed')));
      const completedCount = Number(completedRows[0]?.count ?? 0);

      const newlyUnlocked: { id: number; name: string; description: string }[] = [];
      for (const badge of allBadges) {
        if (ownedSet.has(badge.id)) continue;
        let qualified = false;
        if (badge.key === 'first_star' && newStars >= 1) qualified = true;
        if (badge.key === 'five_stars' && newStars >= 5) qualified = true;
        if (badge.key === 'ten_stars' && newStars >= 10) qualified = true;
        if (badge.key === 'twenty_five_stars' && newStars >= 25) qualified = true;
        if (badge.key === 'duo_spark' && params.activityType === 'duo_game') qualified = true;
        if (badge.key === 'team_spirit' && params.activityType === 'group_game') qualified = true;
        if (badge.key === 'consistent_player' && completedCount >= 5) qualified = true;

        if (qualified) {
          await tx
            .insert(userBadges)
            .values({ userId: params.userId, badgeId: badge.id })
            .onConflictDoNothing();
          newlyUnlocked.push({ id: badge.id, name: badge.name, description: badge.description });
        }
      }

      return {
        awarded: true,
        starEntry: inserted[0],
        newStars,
        newLevel,
        newXp,
        newlyUnlocked,
      };
    });

    if (outcome.awarded) {
      await createNotificationIfEnabled({
        userId: params.userId,
        type: 'star_earned',
        title: '+1 Estrella obtenida',
        body: `Completaste "${params.activityName}" y ganaste una estrella permanente.`,
        linkTarget: 'profile:stars',
      });

      for (const badge of outcome.newlyUnlocked || []) {
        await createNotificationIfEnabled({
          userId: params.userId,
          type: 'new_achievement',
          title: `Logro desbloqueado: ${badge.name}`,
          body: badge.description,
          linkTarget: 'ranking:badges',
        });
      }

      realtimeHub.sendToUser(params.userId, 'star:awarded', {
        activityName: params.activityName,
        newStars: outcome.newStars,
        newLevel: outcome.newLevel,
        newlyUnlocked: outcome.newlyUnlocked || [],
      });
      realtimeHub.broadcast('team:global', 'ranking:updated', { userId: params.userId });
    }

    return outcome;
  } catch (err) {
    console.error('Star award failed:', err);
    throw new Error('No se pudo registrar la estrella.', { cause: err });
  }
}

export async function recalculateUserStars(userId: number) {
  const [sumRow] = await db
    .select({
      totalStars: sql<number>`COALESCE(SUM(CASE WHEN ${starHistory.isRevoked} = false THEN ${starHistory.starsDelta} ELSE 0 END), 0)::int`,
    })
    .from(starHistory)
    .where(eq(starHistory.userId, userId));

  const totalStars = Math.max(0, Number(sumRow?.totalStars ?? 0));
  await db.update(users).set({ starsCount: totalStars }).where(eq(users.id, userId));
  return totalStars;
}
