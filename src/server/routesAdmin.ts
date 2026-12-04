import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../db/index.ts';
import {
  activities,
  badges,
  gameParticipants,
  gameRooms,
  invites,
  messages,
  notifications,
  passwordResets,
  reports,
  sessions,
  starCorrections,
  starHistory,
  users,
} from '../db/schema.ts';
import { and, desc, eq, gt, gte, isNull, or, sql } from 'drizzle-orm';
import { AuthRequest, hashToken, requireAdmin } from './auth.ts';
import { createNotificationIfEnabled, recalculateUserStars } from './starEngine.ts';
import { realtimeHub } from './realtimeHub.ts';
import { ensureUserInDefaultChats } from './seed.ts';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

// 1. Member Management
adminRouter.get('/members', async (_req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        alias: users.alias,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: users.role,
        status: users.status,
        inviteCodeUsed: users.inviteCodeUsed,
        starsCount: users.starsCount,
        level: users.level,
        joinedAt: users.joinedAt,
        archivedAt: users.archivedAt,
        lastActiveAt: users.lastActiveAt,
      })
      .from(users)
      .orderBy(desc(users.joinedAt));

    return res.json({ members: rows });
  } catch (err) {
    console.error('Admin members error:', err);
    return res.status(500).json({ error: 'Error cargando integrantes.' });
  }
});

adminRouter.patch('/members/:id', async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    const admin = req.authUser!;
    if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'ID inválido.' });

    const { status, role } = req.body || {};
    if (targetId === admin.id && (status === 'suspended' || status === 'archived' || role === 'member')) {
      return res.status(400).json({ error: 'No puedes degradar ni archivar tu propia cuenta administradora.' });
    }

    const updateData: Partial<typeof users.$inferInsert> = {};
    if (['pending', 'approved', 'suspended', 'archived'].includes(status)) {
      updateData.status = status;
      if (status === 'archived') {
        updateData.archivedAt = new Date();
      }
    }
    if (['member', 'moderator', 'admin'].includes(role)) {
      updateData.role = role;
    }

    const [updated] = await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, targetId))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Integrante no encontrado.' });

    if (status === 'approved') {
      await ensureUserInDefaultChats(targetId);
      await createNotificationIfEnabled({
        userId: targetId,
        type: 'new_activity',
        title: 'Acceso aprobado en PLAYCLOUW',
        body: 'Tu cuenta fue aprobada por administración. ¡Ya puedes jugar y sumar estrellas!',
        linkTarget: 'home',
      });
    }

    return res.json({ member: updated });
  } catch (err) {
    console.error('Admin update member error:', err);
    return res.status(500).json({ error: 'No se pudo actualizar el integrante.' });
  }
});

// Permanent account deletion (admin only, preserves other members' stars & statistics)
adminRouter.delete('/members/:id', async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    const admin = req.authUser!;
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'ID de integrante inválido.' });
    }
    if (targetId === admin.id) {
      return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta administradora desde aquí.' });
    }

    const [target] = await db
      .select({ id: users.id, alias: users.alias, username: users.username, email: users.email })
      .from(users)
      .where(eq(users.id, targetId));

    if (!target) {
      return res.status(404).json({ error: 'Integrante no encontrado.' });
    }

    await db.delete(sessions).where(eq(sessions.userId, targetId));
    await db.delete(users).where(eq(users.id, targetId));

    return res.json({
      ok: true,
      deletedId: targetId,
      message: `La cuenta de ${target.alias} (@${target.username}) fue eliminada permanentemente.`,
    });
  } catch (err) {
    console.error('Admin delete member error:', err);
    return res.status(500).json({ error: 'Error eliminando permanentemente la cuenta.' });
  }
});

// 2. Invites Management
adminRouter.get('/invites', async (_req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(invites).orderBy(desc(invites.createdAt));
    return res.json({ invites: rows });
  } catch (err) {
    console.error('Admin invites error:', err);
    return res.status(500).json({ error: 'Error cargando invitaciones.' });
  }
});

adminRouter.post('/invites', async (req: AuthRequest, res) => {
  try {
    const { label, maxUses, autoApprove, expiresInDays } = req.body || {};
    const code = `CLOUW-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const expiresAt =
      typeof expiresInDays === 'number' && expiresInDays > 0
        ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
        : null;

    const [created] = await db
      .insert(invites)
      .values({
        code,
        label: String(label || 'Invitación de equipo').slice(0, 60),
        createdById: req.authUser!.id,
        maxUses: Math.max(1, Math.min(100, Number(maxUses) || 10)),
        autoApprove: autoApprove !== false,
        expiresAt,
      })
      .returning();

    return res.status(201).json({ invite: created });
  } catch (err) {
    console.error('Create invite error:', err);
    return res.status(500).json({ error: 'No se pudo crear la invitación.' });
  }
});

adminRouter.patch('/invites/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const isActive = Boolean(req.body?.isActive);
    const [updated] = await db
      .update(invites)
      .set({ isActive })
      .where(eq(invites.id, id))
      .returning();
    return res.json({ invite: updated });
  } catch (err) {
    console.error('Toggle invite error:', err);
    return res.status(500).json({ error: 'Error actualizando la invitación.' });
  }
});

// 2b. Password Recovery Codes for Admins
adminRouter.get('/password-resets', async (req: AuthRequest, res) => {
  try {
    const admin = req.authUser!;
    const recentNotifs = await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, admin.id),
          or(
            eq(notifications.type, 'password_reset'),
            sql`${notifications.title} LIKE 'Recuperación solicitada%'`
          )
        )
      )
      .orderBy(desc(notifications.createdAt))
      .limit(15);

    const activePending = await db
      .select({
        id: passwordResets.id,
        userId: users.id,
        alias: users.alias,
        username: users.username,
        email: users.email,
        expiresAt: passwordResets.expiresAt,
        createdAt: passwordResets.createdAt,
      })
      .from(passwordResets)
      .innerJoin(users, eq(passwordResets.userId, users.id))
      .where(and(isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())))
      .orderBy(desc(passwordResets.createdAt))
      .limit(15);

    return res.json({
      notifications: recentNotifs,
      activeRequests: activePending,
    });
  } catch (err) {
    console.error('Admin password resets error:', err);
    return res.status(500).json({ error: 'Error cargando solicitudes de recuperación.' });
  }
});

adminRouter.post('/password-resets/:userId', async (req: AuthRequest, res) => {
  try {
    const targetUserId = Number(req.params.userId);
    if (!Number.isInteger(targetUserId)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }
    const [target] = await db.select().from(users).where(eq(users.id, targetUserId));
    if (!target) {
      return res.status(404).json({ error: 'Integrante no encontrado.' });
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 20 * 60 * 1000);
    await db.insert(passwordResets).values({
      userId: target.id,
      codeHash: hashToken(code),
      expiresAt,
    });

    const [notif] = await db
      .insert(notifications)
      .values({
        userId: req.authUser!.id,
        type: 'password_reset',
        title: `Recuperación generada (${target.alias})`,
        body: `Código temporal para ${target.email} (@${target.username}): ${code} (expira en 20 min).`,
        linkTarget: 'admin:members',
      })
      .returning();

    if (notif) {
      realtimeHub.sendToUser(req.authUser!.id, 'notification:new', { notification: notif });
    }

    return res.status(201).json({
      code,
      email: target.email,
      username: target.username,
      alias: target.alias,
      expiresAt,
    });
  } catch (err) {
    console.error('Generate recovery code error:', err);
    return res.status(500).json({ error: 'No se pudo generar el código de recuperación.' });
  }
});

// 3. Real Private Participation Analytics
adminRouter.get('/analytics', async (req: AuthRequest, res) => {
  try {
    const period = typeof req.query.period === 'string' ? req.query.period : 'all'; // 'week' | 'month' | 'season' | 'all'
    const mode = typeof req.query.mode === 'string' ? req.query.mode : 'all'; // 'all' | 'individual' | 'duo' | 'group'

    let windowStart: Date | null = null;
    if (period === 'week') windowStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    if (period === 'month') windowStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    if (period === 'season') windowStart = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

    const activeMembers = await db
      .select({
        id: users.id,
        alias: users.alias,
        username: users.username,
        avatarUrl: users.avatarUrl,
        starsCount: users.starsCount,
        joinedAt: users.joinedAt,
        lastActiveAt: users.lastActiveAt,
      })
      .from(users)
      .where(eq(users.status, 'approved'));

    const allParticipations = await db
      .select({
        participant: gameParticipants,
        category: gameRooms.category,
      })
      .from(gameParticipants)
      .innerJoin(gameRooms, eq(gameParticipants.roomId, gameRooms.id))
      .where(windowStart ? gte(gameParticipants.joinedAt, windowStart) : sql`true`);

    const filteredParticipations =
      mode === 'all' ? allParticipations : allParticipations.filter((p) => p.category === mode);

    const starEvents = await db
      .select()
      .from(starHistory)
      .where(
        windowStart
          ? and(eq(starHistory.isRevoked, false), gte(starHistory.awardedAt, windowStart))
          : eq(starHistory.isRevoked, false)
      );

    const memberStats = activeMembers.map((m) => {
      const mine = filteredParticipations.filter((p) => p.participant.userId === m.id);
      const completed = mine.filter((p) => p.participant.status === 'completed').length;
      const wins = mine.filter((p) => p.participant.isWinner).length;
      const pending = mine.filter((p) => p.participant.status === 'joined' || p.participant.status === 'invited').length;
      const abandoned = mine.filter((p) => p.participant.status === 'abandoned').length;

      const indCount = allParticipations.filter(
        (p) => p.participant.userId === m.id && p.category === 'individual' && p.participant.status === 'completed'
      ).length;
      const duoCount = allParticipations.filter(
        (p) => p.participant.userId === m.id && p.category === 'duo' && p.participant.status === 'completed'
      ).length;
      const grpCount = allParticipations.filter(
        (p) => p.participant.userId === m.id && p.category === 'group' && p.participant.status === 'completed'
      ).length;

      const periodStars = starEvents
        .filter((s) => s.userId === m.id)
        .reduce((acc, s) => acc + s.starsDelta, 0);

      return {
        ...m,
        completed,
        wins,
        pending,
        abandoned,
        totalParticipations: mine.length,
        individualCount: indCount,
        duoCount,
        groupCount: grpCount,
        periodStars,
      };
    });

    const sortedByActivity = [...memberStats].sort((a, b) => b.completed - a.completed);
    const mostActive = sortedByActivity.slice(0, 5);
    const leastActive = [...memberStats].filter((m) => m.completed > 0).sort((a, b) => a.completed - b.completed).slice(0, 5);
    const zeroParticipation = memberStats.filter((m) => m.totalParticipations === 0 && m.periodStars === 0);

    return res.json({
      summary: {
        totalActiveMembers: activeMembers.length,
        totalCompleted: memberStats.reduce((a, b) => a + b.completed, 0),
        totalPending: memberStats.reduce((a, b) => a + b.pending, 0),
        totalAbandoned: memberStats.reduce((a, b) => a + b.abandoned, 0),
        zeroParticipationCount: zeroParticipation.length,
      },
      mostActive,
      leastActive,
      zeroParticipation,
      members: sortedByActivity,
    });
  } catch (err) {
    console.error('Admin analytics error:', err);
    return res.status(500).json({ error: 'Error generando estadísticas de participación.' });
  }
});

// 4. Star Ledger Audit & Logged Corrections (No unlogged manual gifts!)
adminRouter.get('/stars', async (_req: AuthRequest, res) => {
  try {
    const ledger = await db
      .select({
        entry: starHistory,
        userAlias: users.alias,
        username: users.username,
      })
      .from(starHistory)
      .innerJoin(users, eq(starHistory.userId, users.id))
      .orderBy(desc(starHistory.awardedAt))
      .limit(150);

    const corrections = await db
      .select({
        correction: starCorrections,
        targetAlias: users.alias,
      })
      .from(starCorrections)
      .innerJoin(users, eq(starCorrections.targetUserId, users.id))
      .orderBy(desc(starCorrections.createdAt))
      .limit(60);

    // Detect any duplicate referenceUid or multiple active entries on same reference
    const seenRefs = new Map<string, number>();
    const duplicateIds: number[] = [];
    for (const row of ledger) {
      if (row.entry.isRevoked) continue;
      const key = `${row.entry.userId}::${row.entry.referenceUid}`;
      if (seenRefs.has(key)) {
        duplicateIds.push(row.entry.id);
      } else {
        seenRefs.set(key, row.entry.id);
      }
    }

    return res.json({
      ledger: ledger.map((l) => ({
        ...l.entry,
        userAlias: l.userAlias,
        username: l.username,
        isPotentialDuplicate: duplicateIds.includes(l.entry.id),
      })),
      corrections: corrections.map((c) => ({ ...c.correction, targetAlias: c.targetAlias })),
    });
  } catch (err) {
    console.error('Admin stars error:', err);
    return res.status(500).json({ error: 'Error cargando auditoría de estrellas.' });
  }
});

adminRouter.post('/stars/correct', async (req: AuthRequest, res) => {
  try {
    const admin = req.authUser!;
    const { targetUserId, starHistoryId, action, reason } = req.body || {};
    const cleanReason = String(reason || '').trim();

    if (!Number.isInteger(targetUserId) || cleanReason.length < 8) {
      return res.status(400).json({
        error: 'Se requiere un motivo detallado (mínimo 8 caracteres) para registrar la corrección.',
      });
    }

    let delta = 0;
    if (action === 'revoke_duplicate' && Number.isInteger(starHistoryId)) {
      await db
        .update(starHistory)
        .set({ isRevoked: true })
        .where(and(eq(starHistory.id, starHistoryId), eq(starHistory.userId, targetUserId)));
      delta = -1;
    } else if (action === 'fix_missing_sync') {
      const refUid = `admin_sync:${Date.now()}:${crypto.randomBytes(2).toString('hex')}`;
      await db.insert(starHistory).values({
        userId: targetUserId,
        activityName: `Corrección de sincronización (${cleanReason.slice(0, 40)})`,
        activityType: 'admin_correction',
        referenceUid: refUid,
        completionConfirmed: true,
        starsDelta: 1,
        isRevoked: false,
      });
      delta = 1;
    } else {
      return res.status(400).json({ error: 'Acción de corrección inválida.' });
    }

    await db.insert(starCorrections).values({
      targetUserId,
      adminUserId: admin.id,
      starHistoryId: Number.isInteger(starHistoryId) ? starHistoryId : null,
      action,
      delta,
      reason: cleanReason,
    });

    const newTotal = await recalculateUserStars(targetUserId);
    return res.json({ ok: true, newTotal });
  } catch (err) {
    console.error('Star correction error:', err);
    return res.status(500).json({ error: 'No se pudo registrar la corrección.' });
  }
});

// 5. Activities & Events Administration
adminRouter.get('/activities', async (_req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(activities).orderBy(desc(activities.createdAt));
    return res.json({ activities: rows });
  } catch (err) {
    console.error('Admin activities error:', err);
    return res.status(500).json({ error: 'Error cargando actividades.' });
  }
});

adminRouter.post('/activities', async (req: AuthRequest, res) => {
  try {
    const admin = req.authUser!;
    const {
      title,
      description,
      category,
      mode,
      playType,
      gameKey,
      rules,
      status,
      isActivityOfDay,
      isEvent,
      scheduledAt,
      deadlineAt,
      imageDataUrl,
      postToActivitiesChat,
      pinInChat,
    } = req.body || {};

    if (!title || !description || !category) {
      return res.status(400).json({ error: 'Título, descripción y categoría son obligatorios.' });
    }

    if (isActivityOfDay) {
      await db.update(activities).set({ isActivityOfDay: false });
    }

    const finalStatus = ['draft', 'scheduled', 'published'].includes(status) ? status : 'published';

    const [created] = await db
      .insert(activities)
      .values({
        title: String(title).trim().slice(0, 90),
        description: String(description).trim().slice(0, 500),
        category: String(category),
        mode: ['individual', 'duo', 'group'].includes(mode) ? mode : 'individual',
        playType: ['realtime', 'async', 'both'].includes(playType) ? playType : 'both',
        gameKey: gameKey ? String(gameKey) : null,
        rules: String(rules || '').trim().slice(0, 500),
        status: finalStatus,
        isActivityOfDay: Boolean(isActivityOfDay),
        isEvent: Boolean(isEvent),
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        deadlineAt: deadlineAt ? new Date(deadlineAt) : null,
        createdById: admin.id,
      })
      .returning();

    let activitiesConvId: number | null = null;
    const validImage =
      typeof imageDataUrl === 'string' &&
      imageDataUrl.trim().startsWith('data:image/') &&
      imageDataUrl.trim().length <= 1_800_000
        ? imageDataUrl.trim()
        : null;

    if (finalStatus === 'published') {
      if (postToActivitiesChat || validImage) {
        activitiesConvId = await ensureUserInDefaultChats(admin.id);
        if (activitiesConvId) {
          const shouldPin = Boolean(pinInChat);
          const [postedMsg] = await db
            .insert(messages)
            .values({
              conversationId: activitiesConvId,
              senderId: admin.id,
              content: created.description,
              imageDataUrl: validImage,
              isActivityPrompt: true,
              activityTitle: created.title,
              isPinned: shouldPin,
              pinnedAt: shouldPin ? new Date() : null,
              pinnedById: shouldPin ? admin.id : null,
            })
            .returning();

          realtimeHub.broadcast(`chat:${activitiesConvId}`, 'chat:message', {
            ...postedMsg,
            senderAlias: admin.alias,
            senderUsername: admin.username,
            senderAvatar: admin.avatarUrl,
            reactions: [],
          });
        }
      }

      const approvedMembers = await db.select({ id: users.id }).from(users).where(eq(users.status, 'approved'));
      for (const m of approvedMembers) {
        await createNotificationIfEnabled({
          userId: m.id,
          type: created.isEvent ? 'upcoming_event' : 'new_activity',
          title: created.isEvent ? `Próximo evento: ${created.title}` : `Nueva actividad: ${created.title}`,
          body: created.description.slice(0, 90),
          linkTarget: activitiesConvId ? `chat:${activitiesConvId}` : 'home',
        });
      }
      realtimeHub.broadcast('team:global', 'activity:published', created);
    }

    return res.status(201).json({ activity: created, activitiesConvId });
  } catch (err) {
    console.error('Admin create activity error:', err);
    return res.status(500).json({ error: 'No se pudo crear la actividad.' });
  }
});

adminRouter.patch('/activities/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { title, description, status, rules, deadlineAt, scheduledAt, isActivityOfDay, resultsSummary } = req.body || {};

    if (isActivityOfDay) {
      await db.update(activities).set({ isActivityOfDay: false });
    }

    const updateData: Partial<typeof activities.$inferInsert> = {};
    if (typeof title === 'string' && title.trim()) updateData.title = title.trim();
    if (typeof description === 'string') updateData.description = description.trim();
    if (typeof rules === 'string') updateData.rules = rules.trim();
    if (['draft', 'scheduled', 'published', 'cancelled', 'completed'].includes(status)) {
      updateData.status = status;
    }
    if (typeof isActivityOfDay === 'boolean') updateData.isActivityOfDay = isActivityOfDay;
    if (deadlineAt !== undefined) updateData.deadlineAt = deadlineAt ? new Date(deadlineAt) : null;
    if (scheduledAt !== undefined) updateData.scheduledAt = scheduledAt ? new Date(scheduledAt) : null;
    if (resultsSummary !== undefined) {
      updateData.resultsSummary = resultsSummary;
      updateData.resultsPublishedAt = new Date();
    }

    const [updated] = await db
      .update(activities)
      .set(updateData)
      .where(eq(activities.id, id))
      .returning();

    if (resultsSummary) {
      const approvedMembers = await db.select({ id: users.id }).from(users).where(eq(users.status, 'approved'));
      for (const m of approvedMembers) {
        await createNotificationIfEnabled({
          userId: m.id,
          type: 'results_published',
          title: `Resultados publicados: ${updated.title}`,
          body: 'Ya puedes consultar los resultados oficiales de esta actividad.',
          linkTarget: 'home',
        });
      }
    }

    return res.json({ activity: updated });
  } catch (err) {
    console.error('Admin update activity error:', err);
    return res.status(500).json({ error: 'No se pudo actualizar la actividad.' });
  }
});

// 6. Badges & Reports Moderation
adminRouter.post('/badges', async (req: AuthRequest, res) => {
  try {
    const { name, description, category, threshold } = req.body || {};
    if (!name || !description) return res.status(400).json({ error: 'Nombre y descripción obligatorios.' });
    const key = `custom_${crypto.randomBytes(3).toString('hex')}`;
    const [created] = await db
      .insert(badges)
      .values({
        key,
        name: String(name).trim().slice(0, 40),
        description: String(description).trim().slice(0, 120),
        category: String(category || 'especial'),
        threshold: Math.max(1, Number(threshold) || 1),
      })
      .returning();
    return res.status(201).json({ badge: created });
  } catch (err) {
    console.error('Create badge error:', err);
    return res.status(500).json({ error: 'No se pudo crear la medalla.' });
  }
});

adminRouter.get('/reports', async (_req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        report: reports,
        reporterAlias: users.alias,
      })
      .from(reports)
      .innerJoin(users, eq(reports.reporterId, users.id))
      .orderBy(desc(reports.createdAt));

    const allUsers = await db.select({ id: users.id, alias: users.alias }).from(users);
    const aliasMap = new Map(allUsers.map((u) => [u.id, u.alias]));

    return res.json({
      reports: rows.map((r) => ({
        ...r.report,
        reporterAlias: r.reporterAlias,
        reportedAlias: aliasMap.get(r.report.reportedUserId) || 'Usuario',
      })),
    });
  } catch (err) {
    console.error('Admin reports error:', err);
    return res.status(500).json({ error: 'Error cargando reportes.' });
  }
});

adminRouter.patch('/reports/:id', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { status, adminNote } = req.body || {};
    const [updated] = await db
      .update(reports)
      .set({
        status: ['open', 'reviewed', 'resolved'].includes(status) ? status : 'reviewed',
        adminNote: String(adminNote || '').slice(0, 300),
      })
      .where(eq(reports.id, id))
      .returning();
    return res.json({ report: updated });
  } catch (err) {
    console.error('Admin update report error:', err);
    return res.status(500).json({ error: 'No se pudo actualizar el reporte.' });
  }
});

// Notification check helper
adminRouter.get('/overview-counts', async (_req: AuthRequest, res) => {
  try {
    const [{ pendingApprovals }] = await db
      .select({ pendingApprovals: sql<number>`COUNT(*)::int` })
      .from(users)
      .where(eq(users.status, 'pending'));

    const [{ openReports }] = await db
      .select({ openReports: sql<number>`COUNT(*)::int` })
      .from(reports)
      .where(eq(reports.status, 'open'));

    return res.json({
      pendingApprovals: Number(pendingApprovals ?? 0),
      openReports: Number(openReports ?? 0),
    });
  } catch (err) {
    console.error('Overview counts error:', err);
    return res.status(500).json({ error: 'Error en contadores.' });
  }
});
