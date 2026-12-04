import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../db/index.ts';
import {
  activities,
  badges,
  conversationMembers,
  conversations,
  drawingLikes,
  drawings,
  gameParticipants,
  gameRooms,
  gameTurns,
  messageReactions,
  messages,
  musicFavorites,
  musicItems,
  musicVotes,
  notifications,
  playlists,
  playlistTracks,
  reports,
  starHistory,
  userBadges,
  userBlocks,
  users,
} from '../db/schema.ts';
import { and, desc, eq, gte, inArray, lte, ne, or, sql } from 'drizzle-orm';
import { AuthRequest, requireApproved } from './auth.ts';
import { awardCompletionStar, createNotificationIfEnabled } from './starEngine.ts';
import { realtimeHub } from './realtimeHub.ts';
import { ensureInitialTeamData, ensureUserInDefaultChats } from './seed.ts';

export const coreRouter = Router();
coreRouter.use(requireApproved);

function isValidHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function validateImagePayload(dataUrl: unknown): string | null {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) return null;
  const trimmed = dataUrl.trim();
  if (trimmed.startsWith('data:image/') && trimmed.length <= 1_800_000) {
    return trimmed;
  }
  return null;
}

async function publishDueScheduledActivities() {
  await db
    .update(activities)
    .set({ status: 'published' })
    .where(and(eq(activities.status, 'scheduled'), lte(activities.scheduledAt, new Date())));
}

// 1. Dashboard Summary
coreRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    await ensureInitialTeamData();
    await publishDueScheduledActivities();
    const me = req.authUser!;

    const publishedActivities = await db
      .select()
      .from(activities)
      .where(eq(activities.status, 'published'))
      .orderBy(desc(activities.isActivityOfDay), desc(activities.createdAt));

    const activityOfDay = publishedActivities.find((a) => a.isActivityOfDay) || publishedActivities[0] || null;
    const upcomingEvents = publishedActivities.filter((a) => a.isEvent).slice(0, 4);

    // Pending game rooms / turns for this user
    const myParticipations = await db
      .select({
        room: gameRooms,
        participant: gameParticipants,
      })
      .from(gameParticipants)
      .innerJoin(gameRooms, eq(gameParticipants.roomId, gameRooms.id))
      .where(
        and(
          eq(gameParticipants.userId, me.id),
          or(eq(gameParticipants.status, 'joined'), eq(gameParticipants.status, 'invited')),
          or(eq(gameRooms.status, 'waiting'), eq(gameRooms.status, 'in_progress'))
        )
      )
      .orderBy(desc(gameRooms.createdAt))
      .limit(8);

    // Popular games based on real play count
    const popularGamesRows = await db
      .select({
        gameKey: gameRooms.gameKey,
        playCount: sql<number>`COUNT(*)::int`,
      })
      .from(gameRooms)
      .groupBy(gameRooms.gameKey)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(6);

    const [songOfDay] = await db
      .select()
      .from(musicItems)
      .where(eq(musicItems.itemType, 'song_of_day'))
      .orderBy(desc(musicItems.createdAt))
      .limit(1);

    const [{ unreadNotifs }] = await db
      .select({ unreadNotifs: sql<number>`COUNT(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, me.id), eq(notifications.isRead, false)));

    const [{ memberCount }] = await db
      .select({ memberCount: sql<number>`COUNT(*)::int` })
      .from(users)
      .where(eq(users.status, 'approved'));

    const recentStars = await db
      .select()
      .from(starHistory)
      .where(and(eq(starHistory.userId, me.id), eq(starHistory.isRevoked, false)))
      .orderBy(desc(starHistory.awardedAt))
      .limit(5);

    return res.json({
      activityOfDay,
      pendingActivities: publishedActivities.slice(0, 4),
      upcomingEvents,
      pendingRooms: myParticipations.map((r) => ({
        ...r.room,
        myStatus: r.participant.status,
        myScore: r.participant.score,
        isMyTurn: r.room.currentTurnUserId === me.id,
      })),
      popularGameKeys: popularGamesRows.map((g) => ({ gameKey: g.gameKey, playCount: Number(g.playCount) })),
      songOfDay: songOfDay || null,
      unreadNotifications: Number(unreadNotifs ?? 0),
      activeMembersCount: Number(memberCount ?? 1),
      recentStars,
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    return res.status(500).json({ error: 'No se pudo cargar el inicio.' });
  }
});

// 2. Active Team Members & Public Profiles
coreRouter.get('/members', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        alias: users.alias,
        avatarUrl: users.avatarUrl,
        bio: users.bio,
        role: users.role,
        starsCount: users.starsCount,
        level: users.level,
        joinedAt: users.joinedAt,
        lastActiveAt: users.lastActiveAt,
      })
      .from(users)
      .where(eq(users.status, 'approved'))
      .orderBy(desc(users.starsCount), users.alias);

    const blockedRows = await db
      .select({ blockedId: userBlocks.blockedId })
      .from(userBlocks)
      .where(eq(userBlocks.blockerId, me.id));
    const blockedSet = new Set(blockedRows.map((b) => b.blockedId));

    return res.json({
      members: rows.map((m) => ({ ...m, isBlockedByMe: blockedSet.has(m.id) })),
    });
  } catch (err) {
    console.error('Members error:', err);
    return res.status(500).json({ error: 'Error al cargar los integrantes.' });
  }
});

coreRouter.get('/members/:id/profile', async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId)) return res.status(400).json({ error: 'ID inválido.' });

    const [member] = await db.select().from(users).where(eq(users.id, targetId));
    if (!member || member.status === 'archived') {
      return res.status(404).json({ error: 'Integrante no encontrado.' });
    }

    const earnedBadges = await db
      .select({
        badge: badges,
        awardedAt: userBadges.awardedAt,
      })
      .from(userBadges)
      .innerJoin(badges, eq(userBadges.badgeId, badges.id))
      .where(eq(userBadges.userId, targetId))
      .orderBy(desc(userBadges.awardedAt));

    const participations = await db
      .select({
        room: gameRooms,
        participant: gameParticipants,
      })
      .from(gameParticipants)
      .innerJoin(gameRooms, eq(gameParticipants.roomId, gameRooms.id))
      .where(eq(gameParticipants.userId, targetId))
      .orderBy(desc(gameParticipants.joinedAt))
      .limit(20);

    const stars = await db
      .select()
      .from(starHistory)
      .where(and(eq(starHistory.userId, targetId), eq(starHistory.isRevoked, false)))
      .orderBy(desc(starHistory.awardedAt))
      .limit(50);

    const recs = await db
      .select()
      .from(musicItems)
      .where(eq(musicItems.recommendedById, targetId))
      .orderBy(desc(musicItems.createdAt))
      .limit(10);

    const completedCount = participations.filter((p) => p.participant.status === 'completed').length;
    const winsCount = participations.filter((p) => p.participant.isWinner).length;

    return res.json({
      profile: {
        id: member.id,
        username: member.username,
        alias: member.alias,
        avatarUrl: member.avatarUrl,
        bio: member.bio,
        role: member.role,
        starsCount: member.starsCount,
        level: member.level,
        xp: member.xp,
        joinedAt: member.joinedAt,
        privacyShowActivity: member.privacyShowActivity,
      },
      stats: {
        completedCount,
        winsCount,
        participationsCount: participations.length,
        recommendationsCount: recs.length,
      },
      badges: earnedBadges.map((eb) => ({ ...eb.badge, awardedAt: eb.awardedAt })),
      starHistory: stars,
      activityHistory: member.privacyShowActivity || req.authUser!.id === targetId || req.authUser!.role === 'admin'
        ? participations.map((p) => ({
            roomId: p.room.id,
            title: p.room.title,
            gameKey: p.room.gameKey,
            category: p.room.category,
            status: p.participant.status,
            score: p.participant.score,
            isWinner: p.participant.isWinner,
            completedAt: p.participant.completedAt,
          }))
        : [],
      recommendations: recs,
    });
  } catch (err) {
    console.error('Member profile error:', err);
    return res.status(500).json({ error: 'No se pudo cargar el perfil.' });
  }
});

// 3. Activities
coreRouter.get('/activities', async (req: AuthRequest, res) => {
  try {
    await publishDueScheduledActivities();
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const rows = await db
      .select()
      .from(activities)
      .where(eq(activities.status, 'published'))
      .orderBy(desc(activities.isActivityOfDay), desc(activities.createdAt));

    const filtered = category === 'all' ? rows : rows.filter((a) => a.category === category);
    const myStars = await db
      .select({ referenceUid: starHistory.referenceUid })
      .from(starHistory)
      .where(and(eq(starHistory.userId, req.authUser!.id), eq(starHistory.isRevoked, false)));
    const completedRefs = new Set(myStars.map((s) => s.referenceUid));

    return res.json({
      activities: filtered.map((a) => ({
        ...a,
        completedByMe: completedRefs.has(`activity:${a.id}`),
      })),
    });
  } catch (err) {
    console.error('Activities error:', err);
    return res.status(500).json({ error: 'Error cargando actividades.' });
  }
});

coreRouter.post('/activities/:id/complete', async (req: AuthRequest, res) => {
  try {
    const actId = Number(req.params.id);
    if (!Number.isInteger(actId)) return res.status(400).json({ error: 'ID inválido.' });

    const [act] = await db.select().from(activities).where(eq(activities.id, actId));
    if (!act || act.status !== 'published') {
      return res.status(404).json({ error: 'Actividad no disponible.' });
    }
    if (act.deadlineAt && new Date(act.deadlineAt) < new Date()) {
      return res.status(400).json({ error: 'La fecha límite de esta actividad ya venció.' });
    }

    const starResult = await awardCompletionStar({
      userId: req.authUser!.id,
      activityName: act.title,
      activityType: 'activity',
      referenceUid: `activity:${act.id}`,
    });

    return res.json({ ok: true, starResult });
  } catch (err) {
    console.error('Complete activity error:', err);
    return res.status(500).json({ error: 'No se pudo completar la actividad.' });
  }
});

// 4. Game Rooms (Real-time & Async)
coreRouter.get('/games/rooms', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const rooms = await db
      .select()
      .from(gameRooms)
      .orderBy(desc(gameRooms.createdAt))
      .limit(60);

    const roomIds = rooms.map((r) => r.id);
    const participants =
      roomIds.length > 0
        ? await db
            .select({
              participant: gameParticipants,
              alias: users.alias,
              avatarUrl: users.avatarUrl,
              username: users.username,
            })
            .from(gameParticipants)
            .innerJoin(users, eq(gameParticipants.userId, users.id))
            .where(inArray(gameParticipants.roomId, roomIds))
        : [];

    const byRoom = new Map<number, typeof participants>();
    for (const p of participants) {
      const list = byRoom.get(p.participant.roomId) || [];
      list.push(p);
      byRoom.set(p.participant.roomId, list);
    }

    const enriched = rooms.map((r) => {
      const list = byRoom.get(r.id) || [];
      const mine = list.find((item) => item.participant.userId === me.id);
      return {
        ...r,
        participants: list.map((item) => ({
          userId: item.participant.userId,
          alias: item.alias,
          username: item.username,
          avatarUrl: item.avatarUrl,
          status: item.participant.status,
          score: item.participant.score,
          isWinner: item.participant.isWinner,
          starAwarded: item.participant.starAwarded,
        })),
        myStatus: mine?.participant.status || null,
        myProgress: mine?.participant.progressJson || null,
      };
    });

    return res.json({ rooms: enriched });
  } catch (err) {
    console.error('List rooms error:', err);
    return res.status(500).json({ error: 'Error al cargar las salas de juego.' });
  }
});

coreRouter.post('/games/rooms', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const {
      gameKey,
      title,
      category,
      syncMode,
      invitedUserIds,
      deadlineAt,
      totalRounds,
      initialState,
      activityId,
    } = req.body || {};

    if (!gameKey || !title || !category) {
      return res.status(400).json({ error: 'Faltan datos para crear la sala.' });
    }

    const roomCode = `PC-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const validDeadline = deadlineAt ? new Date(deadlineAt) : null;

    const [room] = await db
      .insert(gameRooms)
      .values({
        roomCode,
        gameKey: String(gameKey),
        title: String(title).slice(0, 80),
        category: String(category),
        syncMode: syncMode === 'async' ? 'async' : 'realtime',
        activityId: typeof activityId === 'number' ? activityId : null,
        hostId: me.id,
        status: category === 'individual' ? 'in_progress' : 'waiting',
        currentRound: 1,
        totalRounds: Math.min(20, Math.max(1, Number(totalRounds) || 5)),
        currentTurnUserId: me.id,
        deadlineAt: validDeadline && !isNaN(validDeadline.getTime()) ? validDeadline : null,
        stateJson: initialState && typeof initialState === 'object' ? initialState : {},
      })
      .returning();

    await db.insert(gameParticipants).values({
      roomId: room.id,
      userId: me.id,
      status: 'joined',
    });

    const inviteList: number[] = Array.isArray(invitedUserIds)
      ? invitedUserIds.filter((id) => Number.isInteger(id) && id !== me.id)
      : [];

    for (const invId of inviteList) {
      await db
        .insert(gameParticipants)
        .values({ roomId: room.id, userId: invId, status: 'invited' })
        .onConflictDoNothing();

      await createNotificationIfEnabled({
        userId: invId,
        type: 'game_invite',
        title: `Invitación a ${room.title}`,
        body: `${me.alias} te invitó a jugar (${room.syncMode === 'realtime' ? 'en tiempo real' : 'a tu propio ritmo'}).`,
        linkTarget: `room:${room.id}`,
      });
    }

    realtimeHub.broadcast('team:global', 'room:created', { roomId: room.id, title: room.title });
    return res.status(201).json({ room });
  } catch (err) {
    console.error('Create room error:', err);
    return res.status(500).json({ error: 'No se pudo crear la sala.' });
  }
});

coreRouter.get('/games/rooms/:id', async (req: AuthRequest, res) => {
  try {
    const roomId = Number(req.params.id);
    if (!Number.isInteger(roomId)) return res.status(400).json({ error: 'ID inválido.' });

    const [room] = await db.select().from(gameRooms).where(eq(gameRooms.id, roomId));
    if (!room) return res.status(404).json({ error: 'Sala no encontrada.' });

    const participants = await db
      .select({
        participant: gameParticipants,
        alias: users.alias,
        username: users.username,
        avatarUrl: users.avatarUrl,
      })
      .from(gameParticipants)
      .innerJoin(users, eq(gameParticipants.userId, users.id))
      .where(eq(gameParticipants.roomId, roomId));

    const turns = await db
      .select({
        turn: gameTurns,
        alias: users.alias,
        avatarUrl: users.avatarUrl,
      })
      .from(gameTurns)
      .innerJoin(users, eq(gameTurns.userId, users.id))
      .where(eq(gameTurns.roomId, roomId))
      .orderBy(gameTurns.createdAt);

    return res.json({
      room,
      participants: participants.map((p) => ({
        ...p.participant,
        alias: p.alias,
        username: p.username,
        avatarUrl: p.avatarUrl,
      })),
      turns: turns.map((t) => ({
        ...t.turn,
        alias: t.alias,
        avatarUrl: t.avatarUrl,
      })),
    });
  } catch (err) {
    console.error('Get room error:', err);
    return res.status(500).json({ error: 'Error al cargar la sala.' });
  }
});

coreRouter.post('/games/rooms/:id/join', async (req: AuthRequest, res) => {
  try {
    const roomId = Number(req.params.id);
    const me = req.authUser!;
    const [room] = await db.select().from(gameRooms).where(eq(gameRooms.id, roomId));
    if (!room) return res.status(404).json({ error: 'Sala no encontrada.' });

    await db
      .insert(gameParticipants)
      .values({ roomId, userId: me.id, status: 'joined' })
      .onConflictDoUpdate({
        target: [gameParticipants.roomId, gameParticipants.userId],
        set: { status: 'joined' },
      });

    if (room.status === 'waiting') {
      await db.update(gameRooms).set({ status: 'in_progress' }).where(eq(gameRooms.id, roomId));
    }

    realtimeHub.broadcast(`room:${roomId}`, 'room:joined', {
      roomId,
      userId: me.id,
      alias: me.alias,
      avatarUrl: me.avatarUrl,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error('Join room error:', err);
    return res.status(500).json({ error: 'No se pudo unir a la sala.' });
  }
});

coreRouter.post('/games/rooms/:id/progress', async (req: AuthRequest, res) => {
  try {
    const roomId = Number(req.params.id);
    const me = req.authUser!;
    const { progressJson, score, statePatch } = req.body || {};

    await db
      .update(gameParticipants)
      .set({
        progressJson: progressJson && typeof progressJson === 'object' ? progressJson : {},
        score: typeof score === 'number' ? Math.max(0, Math.round(score)) : undefined,
      })
      .where(and(eq(gameParticipants.roomId, roomId), eq(gameParticipants.userId, me.id)));

    if (statePatch && typeof statePatch === 'object') {
      const [room] = await db.select().from(gameRooms).where(eq(gameRooms.id, roomId));
      if (room) {
        const merged = { ...(room.stateJson || {}), ...statePatch };
        await db.update(gameRooms).set({ stateJson: merged }).where(eq(gameRooms.id, roomId));
        realtimeHub.broadcast(`room:${roomId}`, 'room:state', { roomId, stateJson: merged }, me.id);
      }
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error('Save progress error:', err);
    return res.status(500).json({ error: 'Error guardando el progreso.' });
  }
});

coreRouter.post('/games/rooms/:id/turn', async (req: AuthRequest, res) => {
  try {
    const roomId = Number(req.params.id);
    const me = req.authUser!;
    const { roundNumber, payload, isCorrect, pointsEarned, statePatch } = req.body || {};

    const [room] = await db.select().from(gameRooms).where(eq(gameRooms.id, roomId));
    if (!room) return res.status(404).json({ error: 'Sala no encontrada.' });

    const pts = Math.max(0, Number(pointsEarned) || 0);

    const [turn] = await db
      .insert(gameTurns)
      .values({
        roomId,
        userId: me.id,
        roundNumber: Number(roundNumber) || room.currentRound,
        payload: payload && typeof payload === 'object' ? payload : {},
        isCorrect: typeof isCorrect === 'boolean' ? isCorrect : null,
        pointsEarned: pts,
      })
      .returning();

    await db
      .update(gameParticipants)
      .set({ score: sql`${gameParticipants.score} + ${pts}` })
      .where(and(eq(gameParticipants.roomId, roomId), eq(gameParticipants.userId, me.id)));

    // Rotate turn for async/duo games
    const allParticipants = await db
      .select()
      .from(gameParticipants)
      .where(eq(gameParticipants.roomId, roomId));

    const others = allParticipants.filter((p) => p.userId !== me.id && p.status !== 'abandoned');
    const nextTurnUserId = others.length > 0 ? others[0].userId : me.id;
    const nextState = statePatch && typeof statePatch === 'object'
      ? { ...(room.stateJson || {}), ...statePatch }
      : room.stateJson || {};

    await db
      .update(gameRooms)
      .set({
        currentTurnUserId: nextTurnUserId,
        currentRound: Math.min(room.totalRounds, (Number(roundNumber) || room.currentRound) + (others.length === 0 ? 1 : 0)),
        stateJson: nextState,
      })
      .where(eq(gameRooms.id, roomId));

    if (others.length > 0 && room.syncMode === 'async') {
      await createNotificationIfEnabled({
        userId: nextTurnUserId,
        type: 'pending_turn',
        title: `Es tu turno en ${room.title}`,
        body: `${me.alias} completó su turno. ¡Continúa la partida!`,
        linkTarget: `room:${room.id}`,
      });
    }

    realtimeHub.broadcast(`room:${roomId}`, 'room:turn', {
      roomId,
      turn: { ...turn, alias: me.alias, avatarUrl: me.avatarUrl },
      nextTurnUserId,
      stateJson: nextState,
    });

    return res.status(201).json({ turn, nextTurnUserId });
  } catch (err) {
    console.error('Submit turn error:', err);
    return res.status(500).json({ error: 'No se pudo enviar el turno.' });
  }
});

// Complete game participation -> confirms valid completion and awards +1 Star automatically!
coreRouter.post('/games/rooms/:id/complete', async (req: AuthRequest, res) => {
  try {
    const roomId = Number(req.params.id);
    const me = req.authUser!;
    const { finalScore, progressJson } = req.body || {};

    const [room] = await db.select().from(gameRooms).where(eq(gameRooms.id, roomId));
    if (!room) return res.status(404).json({ error: 'Sala no encontrada.' });

    const [participant] = await db
      .select()
      .from(gameParticipants)
      .where(and(eq(gameParticipants.roomId, roomId), eq(gameParticipants.userId, me.id)));

    if (!participant) {
      return res.status(403).json({ error: 'Debes unirte a la partida antes de completarla.' });
    }
    if (participant.status === 'abandoned') {
      return res.status(400).json({ error: 'Una partida abandonada no otorga estrella.' });
    }
    if (room.deadlineAt && new Date(room.deadlineAt) < new Date() && participant.status !== 'completed') {
      return res.status(400).json({ error: 'La fecha límite de esta partida ha finalizado.' });
    }

    const cleanScore = typeof finalScore === 'number' ? Math.max(0, Math.round(finalScore)) : participant.score;

    await db
      .update(gameParticipants)
      .set({
        status: 'completed',
        score: cleanScore,
        progressJson: progressJson && typeof progressJson === 'object' ? progressJson : participant.progressJson,
        completedAt: new Date(),
      })
      .where(eq(gameParticipants.id, participant.id));

    // Award exactly ONE star per valid completion (idempotent via unique referenceUid)
    const activityType =
      room.category === 'duo'
        ? 'duo_game'
        : room.category === 'group'
          ? 'group_game'
          : 'individual_game';

    const starResult = await awardCompletionStar({
      userId: me.id,
      activityName: room.title,
      activityType,
      referenceUid: `room:${room.id}`,
    });

    if (starResult.awarded) {
      await db
        .update(gameParticipants)
        .set({ starAwarded: true })
        .where(eq(gameParticipants.id, participant.id));
    }

    // Check if all joined participants completed -> finalize room & mark winner
    const allParticipants = await db
      .select()
      .from(gameParticipants)
      .where(eq(gameParticipants.roomId, roomId));

    const activeParticipants = allParticipants.filter((p) => p.status !== 'abandoned');
    const allDone =
      activeParticipants.length > 0 && activeParticipants.every((p) => p.status === 'completed');

    if (allDone) {
      const topScore = Math.max(...activeParticipants.map((p) => p.score));
      for (const p of activeParticipants) {
        await db
          .update(gameParticipants)
          .set({ isWinner: p.score === topScore && topScore > 0 })
          .where(eq(gameParticipants.id, p.id));

        if (p.userId !== me.id) {
          await createNotificationIfEnabled({
            userId: p.userId,
            type: 'results_published',
            title: `Resultados listos: ${room.title}`,
            body: `Todos finalizaron la partida. Consulta el marcador final.`,
            linkTarget: `room:${room.id}`,
          });
        }
      }
      await db
        .update(gameRooms)
        .set({ status: 'completed', completedAt: new Date() })
        .where(eq(gameRooms.id, roomId));
    }

    realtimeHub.broadcast(`room:${roomId}`, 'room:completed', {
      roomId,
      userId: me.id,
      allDone,
    });

    return res.json({ ok: true, starResult, allDone });
  } catch (err) {
    console.error('Complete room error:', err);
    return res.status(500).json({ error: 'No se pudo registrar la finalización.' });
  }
});

// Abandon game -> explicitly awards NO star
coreRouter.post('/games/rooms/:id/abandon', async (req: AuthRequest, res) => {
  try {
    const roomId = Number(req.params.id);
    const me = req.authUser!;
    await db
      .update(gameParticipants)
      .set({ status: 'abandoned', starAwarded: false })
      .where(
        and(
          eq(gameParticipants.roomId, roomId),
          eq(gameParticipants.userId, me.id),
          ne(gameParticipants.status, 'completed')
        )
      );
    return res.json({ ok: true });
  } catch (err) {
    console.error('Abandon room error:', err);
    return res.status(500).json({ error: 'No se pudo registrar el abandono.' });
  }
});

// Offline sync endpoint -> replays queued completions cleanly once online
coreRouter.post('/games/sync-offline', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const results: unknown[] = [];

    for (const item of items.slice(0, 20)) {
      const roomId = Number(item?.roomId);
      if (!Number.isInteger(roomId)) continue;
      const [room] = await db.select().from(gameRooms).where(eq(gameRooms.id, roomId));
      if (!room) continue;
      const [participant] = await db
        .select()
        .from(gameParticipants)
        .where(and(eq(gameParticipants.roomId, roomId), eq(gameParticipants.userId, me.id)));

      if (!participant || participant.status === 'abandoned') continue;

      const score = typeof item?.finalScore === 'number' ? Math.max(0, Math.round(item.finalScore)) : participant.score;
      await db
        .update(gameParticipants)
        .set({ status: 'completed', score, completedAt: new Date() })
        .where(eq(gameParticipants.id, participant.id));

      const activityType =
        room.category === 'duo'
          ? 'duo_game'
          : room.category === 'group'
            ? 'group_game'
            : 'individual_game';

      const starResult = await awardCompletionStar({
        userId: me.id,
        activityName: room.title,
        activityType,
        referenceUid: `room:${room.id}`,
      });
      if (starResult.awarded) {
        await db
          .update(gameParticipants)
          .set({ starAwarded: true })
          .where(eq(gameParticipants.id, participant.id));
      }
      results.push({ roomId, starResult });
    }
    return res.json({ synced: results });
  } catch (err) {
    console.error('Offline sync error:', err);
    return res.status(500).json({ error: 'Error sincronizando datos pendientes.' });
  }
});

// 5. Drawings & Creative Studio
coreRouter.get('/drawings', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const rows = await db
      .select({
        drawing: drawings,
        creatorAlias: users.alias,
        creatorAvatar: users.avatarUrl,
      })
      .from(drawings)
      .innerJoin(users, eq(drawings.creatorId, users.id))
      .orderBy(desc(drawings.createdAt))
      .limit(50);

    const myLikes = await db
      .select({ drawingId: drawingLikes.drawingId })
      .from(drawingLikes)
      .where(eq(drawingLikes.userId, me.id));
    const likedSet = new Set(myLikes.map((l) => l.drawingId));

    return res.json({
      drawings: rows.map((r) => ({
        ...r.drawing,
        creatorAlias: r.creatorAlias,
        creatorAvatar: r.creatorAvatar,
        likedByMe: likedSet.has(r.drawing.id),
      })),
    });
  } catch (err) {
    console.error('Drawings list error:', err);
    return res.status(500).json({ error: 'Error al cargar la galería.' });
  }
});

coreRouter.post('/drawings', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const { title, mode, imageDataUrl, roomId, awardChallengeStar } = req.body || {};
    const validImage = validateImagePayload(imageDataUrl);
    if (!validImage) {
      return res.status(400).json({ error: 'Imagen de dibujo inválida.' });
    }

    const cleanTitle = String(title || 'Obra sin título').trim().slice(0, 64);
    const cleanMode = ['free', 'coloring', 'collab', 'battle', 'timed'].includes(mode) ? mode : 'free';

    const [created] = await db
      .insert(drawings)
      .values({
        title: cleanTitle,
        mode: cleanMode,
        creatorId: me.id,
        roomId: typeof roomId === 'number' ? roomId : null,
        imageDataUrl: validImage,
      })
      .returning();

    // Unlock creative brush badge if first drawing
    const [creativeBadge] = await db.select().from(badges).where(eq(badges.key, 'creative_brush'));
    if (creativeBadge) {
      await db
        .insert(userBadges)
        .values({ userId: me.id, badgeId: creativeBadge.id })
        .onConflictDoNothing();
    }

    let starResult = null;
    if (awardChallengeStar && (cleanMode === 'timed' || cleanMode === 'battle' || cleanMode === 'collab')) {
      starResult = await awardCompletionStar({
        userId: me.id,
        activityName: `Reto Creativo: ${cleanTitle}`,
        activityType: 'challenge',
        referenceUid: `drawing:${created.id}`,
      });
    }

    realtimeHub.broadcast('team:global', 'drawing:created', { id: created.id, creatorAlias: me.alias });
    return res.status(201).json({ drawing: created, starResult });
  } catch (err) {
    console.error('Save drawing error:', err);
    return res.status(500).json({ error: 'No se pudo guardar el dibujo.' });
  }
});

coreRouter.post('/drawings/:id/like', async (req: AuthRequest, res) => {
  try {
    const drawingId = Number(req.params.id);
    const me = req.authUser!;

    const existing = await db
      .select()
      .from(drawingLikes)
      .where(and(eq(drawingLikes.drawingId, drawingId), eq(drawingLikes.userId, me.id)));

    if (existing.length > 0) {
      await db
        .delete(drawingLikes)
        .where(and(eq(drawingLikes.drawingId, drawingId), eq(drawingLikes.userId, me.id)));
      await db
        .update(drawings)
        .set({ likesCount: sql`GREATEST(0, ${drawings.likesCount} - 1)` })
        .where(eq(drawings.id, drawingId));
      return res.json({ liked: false });
    }

    await db.insert(drawingLikes).values({ drawingId, userId: me.id });
    await db
      .update(drawings)
      .set({ likesCount: sql`${drawings.likesCount} + 1` })
      .where(eq(drawings.id, drawingId));
    return res.json({ liked: true });
  } catch (err) {
    console.error('Like drawing error:', err);
    return res.status(500).json({ error: 'Error al reaccionar al dibujo.' });
  }
});

// 6. Music
coreRouter.get('/music', async (req: AuthRequest, res) => {
  try {
    await ensureInitialTeamData();
    const me = req.authUser!;

    const items = await db
      .select({
        item: musicItems,
        recommendedByAlias: users.alias,
      })
      .from(musicItems)
      .leftJoin(users, eq(musicItems.recommendedById, users.id))
      .orderBy(desc(musicItems.createdAt));

    const voteCounts = await db
      .select({
        musicItemId: musicVotes.musicItemId,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(musicVotes)
      .groupBy(musicVotes.musicItemId);
    const voteMap = new Map(voteCounts.map((v) => [v.musicItemId, Number(v.count)]));

    const myVotes = await db
      .select({ musicItemId: musicVotes.musicItemId })
      .from(musicVotes)
      .where(eq(musicVotes.userId, me.id));
    const myVoteSet = new Set(myVotes.map((v) => v.musicItemId));

    const myFavs = await db
      .select({ musicItemId: musicFavorites.musicItemId })
      .from(musicFavorites)
      .where(eq(musicFavorites.userId, me.id));
    const myFavSet = new Set(myFavs.map((f) => f.musicItemId));

    const allPlaylists = await db.select().from(playlists).orderBy(desc(playlists.createdAt));
    const tracks = await db
      .select({
        track: playlistTracks,
        addedByAlias: users.alias,
      })
      .from(playlistTracks)
      .leftJoin(users, eq(playlistTracks.addedById, users.id))
      .orderBy(desc(playlistTracks.createdAt));

    return res.json({
      items: items.map((r) => ({
        ...r.item,
        recommendedByAlias: r.recommendedByAlias || 'Equipo PLAYCLOUW',
        votesCount: voteMap.get(r.item.id) || 0,
        votedByMe: myVoteSet.has(r.item.id),
        favoritedByMe: myFavSet.has(r.item.id),
      })),
      playlists: allPlaylists.map((pl) => ({
        ...pl,
        tracks: tracks
          .filter((t) => t.track.playlistId === pl.id)
          .map((t) => ({ ...t.track, addedByAlias: t.addedByAlias || 'Equipo' })),
      })),
    });
  } catch (err) {
    console.error('Music load error:', err);
    return res.status(500).json({ error: 'Error cargando la sección musical.' });
  }
});

coreRouter.post('/music/recommend', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const { title, artist, album, moodTag, externalUrl, provider, itemType, note } = req.body || {};
    if (!title || !artist || !externalUrl || !isValidHttpsUrl(String(externalUrl))) {
      return res.status(400).json({ error: 'Ingresa título, artista y un enlace válido (Spotify, YouTube Music o Apple Music).' });
    }

    const allowedType =
      me.role === 'admin' && ['song_of_day', 'artist_of_week', 'album_rec', 'member_rec', 'vote_candidate'].includes(itemType)
        ? itemType
        : ['album_rec', 'vote_candidate', 'member_rec'].includes(itemType)
          ? itemType
          : 'member_rec';

    const [created] = await db
      .insert(musicItems)
      .values({
        title: String(title).trim().slice(0, 80),
        artist: String(artist).trim().slice(0, 80),
        album: String(album || '').trim().slice(0, 80),
        moodTag: String(moodTag || 'chill').trim(),
        externalUrl: String(externalUrl).trim(),
        provider: String(provider || 'Spotify').trim(),
        itemType: allowedType,
        note: String(note || '').trim().slice(0, 200),
        recommendedById: me.id,
      })
      .returning();

    return res.status(201).json({ item: created });
  } catch (err) {
    console.error('Music recommend error:', err);
    return res.status(500).json({ error: 'No se pudo guardar la recomendación.' });
  }
});

coreRouter.post('/music/:id/vote', async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params.id);
    const me = req.authUser!;

    const existing = await db
      .select()
      .from(musicVotes)
      .where(and(eq(musicVotes.musicItemId, itemId), eq(musicVotes.userId, me.id)));

    if (existing.length > 0) {
      await db
        .delete(musicVotes)
        .where(and(eq(musicVotes.musicItemId, itemId), eq(musicVotes.userId, me.id)));
      return res.json({ voted: false });
    }
    await db.insert(musicVotes).values({ musicItemId: itemId, userId: me.id });
    return res.json({ voted: true });
  } catch (err) {
    console.error('Music vote error:', err);
    return res.status(500).json({ error: 'Error al registrar tu voto.' });
  }
});

coreRouter.post('/music/:id/favorite', async (req: AuthRequest, res) => {
  try {
    const itemId = Number(req.params.id);
    const me = req.authUser!;

    const existing = await db
      .select()
      .from(musicFavorites)
      .where(and(eq(musicFavorites.musicItemId, itemId), eq(musicFavorites.userId, me.id)));

    if (existing.length > 0) {
      await db
        .delete(musicFavorites)
        .where(and(eq(musicFavorites.musicItemId, itemId), eq(musicFavorites.userId, me.id)));
      return res.json({ favorited: false });
    }
    await db.insert(musicFavorites).values({ musicItemId: itemId, userId: me.id });
    return res.json({ favorited: true });
  } catch (err) {
    console.error('Music favorite error:', err);
    return res.status(500).json({ error: 'Error al guardar favorito.' });
  }
});

coreRouter.post('/playlists', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const { title, description, mood, isCollaborative } = req.body || {};
    if (!title || String(title).trim().length < 2) {
      return res.status(400).json({ error: 'El nombre de la playlist es obligatorio.' });
    }
    const [created] = await db
      .insert(playlists)
      .values({
        title: String(title).trim().slice(0, 60),
        description: String(description || '').trim().slice(0, 160),
        mood: String(mood || 'chill'),
        isCollaborative: isCollaborative !== false,
        creatorId: me.id,
      })
      .returning();
    return res.status(201).json({ playlist: { ...created, tracks: [] } });
  } catch (err) {
    console.error('Create playlist error:', err);
    return res.status(500).json({ error: 'No se pudo crear la playlist.' });
  }
});

coreRouter.post('/playlists/:id/tracks', async (req: AuthRequest, res) => {
  try {
    const playlistId = Number(req.params.id);
    const me = req.authUser!;
    const { title, artist, externalUrl } = req.body || {};
    if (!title || !artist || !externalUrl || !isValidHttpsUrl(String(externalUrl))) {
      return res.status(400).json({ error: 'Título, artista y enlace válido requeridos.' });
    }

    const [pl] = await db.select().from(playlists).where(eq(playlists.id, playlistId));
    if (!pl) return res.status(404).json({ error: 'Playlist no encontrada.' });
    if (!pl.isCollaborative && pl.creatorId !== me.id && me.role !== 'admin') {
      return res.status(403).json({ error: 'Esta playlist no es colaborativa.' });
    }

    const [track] = await db
      .insert(playlistTracks)
      .values({
        playlistId,
        title: String(title).trim().slice(0, 80),
        artist: String(artist).trim().slice(0, 80),
        externalUrl: String(externalUrl).trim(),
        addedById: me.id,
      })
      .returning();

    return res.status(201).json({ track: { ...track, addedByAlias: me.alias } });
  } catch (err) {
    console.error('Add track error:', err);
    return res.status(500).json({ error: 'No se pudo agregar la canción.' });
  }
});

// 7. Chat & Messaging
coreRouter.get('/chat/conversations', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const activitiesConvId = await ensureUserInDefaultChats(me.id);

    const myMemberships = await db
      .select({
        conv: conversations,
        membership: conversationMembers,
      })
      .from(conversationMembers)
      .innerJoin(conversations, eq(conversationMembers.conversationId, conversations.id))
      .where(eq(conversationMembers.userId, me.id))
      .orderBy(desc(conversations.createdAt));

    const convIds = myMemberships.map((m) => m.conv.id);
    const otherMembers =
      convIds.length > 0
        ? await db
            .select({
              conversationId: conversationMembers.conversationId,
              userId: users.id,
              alias: users.alias,
              avatarUrl: users.avatarUrl,
              username: users.username,
            })
            .from(conversationMembers)
            .innerJoin(users, eq(conversationMembers.userId, users.id))
            .where(inArray(conversationMembers.conversationId, convIds))
        : [];

    const result = [];
    for (const item of myMemberships) {
      const [{ unread }] = await db
        .select({ unread: sql<number>`COUNT(*)::int` })
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, item.conv.id),
            ne(messages.senderId, me.id),
            eq(messages.isDeleted, false),
            gte(messages.createdAt, item.membership.lastReadAt)
          )
        );

      const [lastMsg] = await db
        .select({
          content: messages.content,
          createdAt: messages.createdAt,
          isDeleted: messages.isDeleted,
          senderAlias: users.alias,
        })
        .from(messages)
        .innerJoin(users, eq(messages.senderId, users.id))
        .where(eq(messages.conversationId, item.conv.id))
        .orderBy(desc(messages.createdAt))
        .limit(1);

      const peers = otherMembers.filter(
        (om) => om.conversationId === item.conv.id && om.userId !== me.id
      );

      result.push({
        ...item.conv,
        displayTitle:
          item.conv.type === 'private' && peers[0]
            ? peers[0].alias
            : item.conv.title,
        peerAvatar: item.conv.type === 'private' && peers[0] ? peers[0].avatarUrl : null,
        peerUserId: item.conv.type === 'private' && peers[0] ? peers[0].userId : null,
        isMuted: item.membership.isMuted,
        unreadCount: Number(unread ?? 0),
        lastMessage: lastMsg || null,
      });
    }

    const typePriority = (t: string) => (t === 'activities' ? 0 : t === 'general' ? 1 : 2);
    result.sort((a, b) => typePriority(a.type) - typePriority(b.type));

    return res.json({ conversations: result, activitiesConvId });
  } catch (err) {
    console.error('Chat conversations error:', err);
    return res.status(500).json({ error: 'Error cargando conversaciones.' });
  }
});

coreRouter.post('/chat/conversations', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const { type, title, memberIds } = req.body || {};
    const cleanType = type === 'duo' ? 'duo' : 'private';
    const targetIds: number[] = Array.isArray(memberIds)
      ? memberIds.filter((id) => Number.isInteger(id) && id !== me.id)
      : [];

    if (targetIds.length === 0) {
      return res.status(400).json({ error: 'Selecciona al menos un integrante.' });
    }

    // Check if private 1:1 already exists
    if (cleanType === 'private' && targetIds.length === 1) {
      const peerId = targetIds[0];
      const myConvs = await db
        .select({ conversationId: conversationMembers.conversationId })
        .from(conversationMembers)
        .innerJoin(conversations, eq(conversationMembers.conversationId, conversations.id))
        .where(and(eq(conversationMembers.userId, me.id), eq(conversations.type, 'private')));

      for (const mc of myConvs) {
        const peerInConv = await db
          .select()
          .from(conversationMembers)
          .where(
            and(
              eq(conversationMembers.conversationId, mc.conversationId),
              eq(conversationMembers.userId, peerId)
            )
          );
        if (peerInConv.length > 0) {
          const [existing] = await db
            .select()
            .from(conversations)
            .where(eq(conversations.id, mc.conversationId));
          return res.json({ conversation: existing });
        }
      }
    }

    const [created] = await db
      .insert(conversations)
      .values({
        type: cleanType,
        title: String(title || (cleanType === 'duo' ? 'Chat de Dúo' : 'Conversación privada')).slice(0, 60),
        createdById: me.id,
      })
      .returning();

    for (const uid of [me.id, ...targetIds]) {
      await db
        .insert(conversationMembers)
        .values({ conversationId: created.id, userId: uid })
        .onConflictDoNothing();
    }

    return res.status(201).json({ conversation: created });
  } catch (err) {
    console.error('Create conversation error:', err);
    return res.status(500).json({ error: 'No se pudo iniciar la conversación.' });
  }
});

coreRouter.get('/chat/conversations/:id/messages', async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    const me = req.authUser!;

    const [membership] = await db
      .select()
      .from(conversationMembers)
      .where(and(eq(conversationMembers.conversationId, convId), eq(conversationMembers.userId, me.id)));

    if (!membership) {
      return res.status(403).json({ error: 'No perteneces a esta conversación.' });
    }

    // Filter out messages from users blocked by me
    const blockedRows = await db
      .select({ blockedId: userBlocks.blockedId })
      .from(userBlocks)
      .where(eq(userBlocks.blockerId, me.id));
    const blockedSet = new Set(blockedRows.map((b) => b.blockedId));

    const rows = await db
      .select({
        msg: messages,
        senderAlias: users.alias,
        senderUsername: users.username,
        senderAvatar: users.avatarUrl,
      })
      .from(messages)
      .innerJoin(users, eq(messages.senderId, users.id))
      .where(eq(messages.conversationId, convId))
      .orderBy(messages.createdAt)
      .limit(120);

    const visibleRows = rows.filter((r) => !blockedSet.has(r.msg.senderId));
    const msgIds = visibleRows.map((r) => r.msg.id);

    const reactions =
      msgIds.length > 0
        ? await db
            .select({
              reaction: messageReactions,
              alias: users.alias,
            })
            .from(messageReactions)
            .innerJoin(users, eq(messageReactions.userId, users.id))
            .where(inArray(messageReactions.messageId, msgIds))
        : [];

    // Mark as read
    await db
      .update(conversationMembers)
      .set({ lastReadAt: new Date() })
      .where(eq(conversationMembers.id, membership.id));

    return res.json({
      messages: visibleRows.map((r) => ({
        ...r.msg,
        content: r.msg.isDeleted ? 'Mensaje eliminado' : r.msg.content,
        imageDataUrl: r.msg.isDeleted ? null : r.msg.imageDataUrl,
        senderAlias: r.senderAlias,
        senderUsername: r.senderUsername,
        senderAvatar: r.senderAvatar,
        reactions: reactions
          .filter((rx) => rx.reaction.messageId === r.msg.id)
          .map((rx) => ({
            emoji: rx.reaction.emoji,
            userId: rx.reaction.userId,
            alias: rx.alias,
          })),
      })),
    });
  } catch (err) {
    console.error('Get messages error:', err);
    return res.status(500).json({ error: 'Error al cargar los mensajes.' });
  }
});

coreRouter.post('/chat/conversations/:id/messages', async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    const me = req.authUser!;
    const { content, imageDataUrl, replyToId, isActivityPrompt, activityTitle, pinMessage } = req.body || {};

    const [membership] = await db
      .select()
      .from(conversationMembers)
      .where(and(eq(conversationMembers.conversationId, convId), eq(conversationMembers.userId, me.id)));

    if (!membership) return res.status(403).json({ error: 'Acceso denegado.' });

    const cleanContent = String(content || '').trim().slice(0, 1500);
    const validImage = validateImagePayload(imageDataUrl);
    if (!cleanContent && !validImage) {
      return res.status(400).json({ error: 'Escribe un mensaje o adjunta una imagen.' });
    }

    const isAdminActivity = me.role === 'admin' && Boolean(isActivityPrompt);
    const shouldPin = me.role === 'admin' && Boolean(pinMessage);
    const cleanActTitle = isAdminActivity && typeof activityTitle === 'string' && activityTitle.trim()
      ? activityTitle.trim().slice(0, 90)
      : null;

    const [created] = await db
      .insert(messages)
      .values({
        conversationId: convId,
        senderId: me.id,
        content: cleanContent || (isAdminActivity ? 'Actividad con imagen' : 'Imagen adjunta'),
        imageDataUrl: validImage,
        replyToId: typeof replyToId === 'number' ? replyToId : null,
        isActivityPrompt: isAdminActivity,
        activityTitle: cleanActTitle,
        isPinned: shouldPin,
        pinnedAt: shouldPin ? new Date() : null,
        pinnedById: shouldPin ? me.id : null,
      })
      .returning();

    const payload = {
      ...created,
      senderAlias: me.alias,
      senderUsername: me.username,
      senderAvatar: me.avatarUrl,
      reactions: [],
    };

    realtimeHub.broadcast(`chat:${convId}`, 'chat:message', payload);

    // Notify unmuted members (skip if blocked)
    const members = await db
      .select()
      .from(conversationMembers)
      .where(and(eq(conversationMembers.conversationId, convId), ne(conversationMembers.userId, me.id)));

    for (const m of members) {
      if (!m.isMuted) {
        const blocked = await db
          .select()
          .from(userBlocks)
          .where(and(eq(userBlocks.blockerId, m.userId), eq(userBlocks.blockedId, me.id)));
        if (blocked.length === 0) {
          await createNotificationIfEnabled({
            userId: m.userId,
            type: isAdminActivity ? 'new_activity' : 'new_message',
            title: isAdminActivity
              ? `Nueva actividad en el chat: ${cleanActTitle || me.alias}`
              : `Nuevo mensaje de ${me.alias}`,
            body: cleanContent.slice(0, 80) || 'Envió una imagen',
            linkTarget: `chat:${convId}`,
          });
        }
      }
    }

    return res.status(201).json({ message: payload });
  } catch (err) {
    console.error('Send message error:', err);
    return res.status(500).json({ error: 'No se pudo enviar el mensaje.' });
  }
});

coreRouter.patch('/chat/messages/:id', async (req: AuthRequest, res) => {
  try {
    const msgId = Number(req.params.id);
    const me = req.authUser!;
    const cleanContent = String(req.body?.content || '').trim().slice(0, 1500);
    if (!cleanContent) return res.status(400).json({ error: 'El mensaje no puede estar vacío.' });

    const [existing] = await db.select().from(messages).where(eq(messages.id, msgId));
    if (!existing || existing.senderId !== me.id) {
      return res.status(403).json({ error: 'Solo puedes editar tus propios mensajes.' });
    }

    const [updated] = await db
      .update(messages)
      .set({ content: cleanContent, isEdited: true, updatedAt: new Date() })
      .where(eq(messages.id, msgId))
      .returning();

    realtimeHub.broadcast(`chat:${existing.conversationId}`, 'chat:edited', {
      id: msgId,
      content: cleanContent,
    });
    return res.json({ message: updated });
  } catch (err) {
    console.error('Edit message error:', err);
    return res.status(500).json({ error: 'No se pudo editar el mensaje.' });
  }
});

coreRouter.delete('/chat/messages/:id', async (req: AuthRequest, res) => {
  try {
    const msgId = Number(req.params.id);
    const me = req.authUser!;
    const [existing] = await db.select().from(messages).where(eq(messages.id, msgId));
    if (!existing || (existing.senderId !== me.id && me.role !== 'admin')) {
      return res.status(403).json({ error: 'No puedes eliminar este mensaje.' });
    }

    await db
      .update(messages)
      .set({ isDeleted: true, content: 'Mensaje eliminado', imageDataUrl: null })
      .where(eq(messages.id, msgId));

    realtimeHub.broadcast(`chat:${existing.conversationId}`, 'chat:deleted', { id: msgId });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete message error:', err);
    return res.status(500).json({ error: 'No se pudo eliminar el mensaje.' });
  }
});

coreRouter.post('/chat/messages/:id/react', async (req: AuthRequest, res) => {
  try {
    const msgId = Number(req.params.id);
    const me = req.authUser!;
    const emoji = String(req.body?.emoji || '').trim().slice(0, 8);
    if (!emoji) return res.status(400).json({ error: 'Emoji requerido.' });

    const [msg] = await db.select().from(messages).where(eq(messages.id, msgId));
    if (!msg) return res.status(404).json({ error: 'Mensaje no encontrado.' });

    const existing = await db
      .select()
      .from(messageReactions)
      .where(
        and(
          eq(messageReactions.messageId, msgId),
          eq(messageReactions.userId, me.id),
          eq(messageReactions.emoji, emoji)
        )
      );

    if (existing.length > 0) {
      await db.delete(messageReactions).where(eq(messageReactions.id, existing[0].id));
      realtimeHub.broadcast(`chat:${msg.conversationId}`, 'chat:reaction', {
        messageId: msgId,
        userId: me.id,
        emoji,
        added: false,
      });
      return res.json({ added: false });
    }

    await db.insert(messageReactions).values({ messageId: msgId, userId: me.id, emoji });
    realtimeHub.broadcast(`chat:${msg.conversationId}`, 'chat:reaction', {
      messageId: msgId,
      userId: me.id,
      alias: me.alias,
      emoji,
      added: true,
    });
    return res.json({ added: true });
  } catch (err) {
    console.error('React error:', err);
    return res.status(500).json({ error: 'No se pudo reaccionar.' });
  }
});

coreRouter.patch('/chat/conversations/:id/mute', async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    const me = req.authUser!;
    const muted = Boolean(req.body?.muted);
    await db
      .update(conversationMembers)
      .set({ isMuted: muted })
      .where(and(eq(conversationMembers.conversationId, convId), eq(conversationMembers.userId, me.id)));
    return res.json({ muted });
  } catch (err) {
    console.error('Mute error:', err);
    return res.status(500).json({ error: 'Error al actualizar silencio.' });
  }
});

// Admin-only: Pin or unpin a message in a chat
coreRouter.patch('/chat/messages/:id/pin', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    if (me.role !== 'admin') {
      return res.status(403).json({ error: 'Solo administración puede fijar mensajes en el chat.' });
    }
    const msgId = Number(req.params.id);
    if (!Number.isInteger(msgId) || msgId <= 0) {
      return res.status(400).json({ error: 'ID de mensaje inválido.' });
    }
    const [existing] = await db.select().from(messages).where(eq(messages.id, msgId));
    if (!existing || existing.isDeleted) {
      return res.status(404).json({ error: 'Mensaje no encontrado.' });
    }

    const nextPinned = typeof req.body?.pinned === 'boolean' ? req.body.pinned : !existing.isPinned;
    const [updated] = await db
      .update(messages)
      .set({
        isPinned: nextPinned,
        pinnedAt: nextPinned ? new Date() : null,
        pinnedById: nextPinned ? me.id : null,
      })
      .where(eq(messages.id, msgId))
      .returning();

    realtimeHub.broadcast(`chat:${existing.conversationId}`, 'chat:pinned', {
      messageId: msgId,
      isPinned: nextPinned,
    });

    return res.json({ message: updated, isPinned: nextPinned });
  } catch (err) {
    console.error('Pin message error:', err);
    return res.status(500).json({ error: 'No se pudo fijar el mensaje.' });
  }
});

// Admin-only: Award +1 permanent star to an image submitted in chat
coreRouter.post('/chat/messages/:id/award-star', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    if (me.role !== 'admin') {
      return res.status(403).json({ error: 'Solo administración puede otorgar estrellas en el chat.' });
    }
    const msgId = Number(req.params.id);
    if (!Number.isInteger(msgId) || msgId <= 0) {
      return res.status(400).json({ error: 'ID de mensaje inválido.' });
    }

    const [msg] = await db.select().from(messages).where(eq(messages.id, msgId));
    if (!msg || msg.isDeleted) {
      return res.status(404).json({ error: 'Mensaje no encontrado.' });
    }
    if (!msg.imageDataUrl) {
      return res.status(400).json({ error: 'Solo puedes otorgar estrella a mensajes con imagen enviada.' });
    }
    if (msg.starAwarded) {
      return res.json({ ok: true, alreadyAwarded: true });
    }

    const activityTitleRaw = typeof req.body?.activityName === 'string' && req.body.activityName.trim()
      ? req.body.activityName.trim()
      : msg.activityTitle || 'Actividad con imagen en chat';

    const starResult = await awardCompletionStar({
      userId: msg.senderId,
      activityName: activityTitleRaw.slice(0, 80),
      activityType: 'activity',
      referenceUid: `chat_activity_msg:${msg.id}`,
    });

    await db
      .update(messages)
      .set({
        starAwarded: true,
        starAwardedById: me.id,
        starAwardedAt: new Date(),
      })
      .where(eq(messages.id, msg.id));

    realtimeHub.broadcast(`chat:${msg.conversationId}`, 'chat:starred', {
      messageId: msg.id,
      userId: msg.senderId,
      starAwarded: true,
    });

    return res.json({ ok: true, starResult });
  } catch (err) {
    console.error('Award chat star error:', err);
    return res.status(500).json({ error: 'No se pudo otorgar la estrella.' });
  }
});

// 8. Safety: Blocks & Reports
coreRouter.get('/safety/blocks', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        block: userBlocks,
        alias: users.alias,
        username: users.username,
        avatarUrl: users.avatarUrl,
      })
      .from(userBlocks)
      .innerJoin(users, eq(userBlocks.blockedId, users.id))
      .where(eq(userBlocks.blockerId, req.authUser!.id));
    return res.json({ blocks: rows });
  } catch (err) {
    console.error('Blocks list error:', err);
    return res.status(500).json({ error: 'Error cargando bloqueados.' });
  }
});

coreRouter.post('/safety/block', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const targetId = Number(req.body?.userId);
    if (!Number.isInteger(targetId) || targetId === me.id) {
      return res.status(400).json({ error: 'Usuario inválido.' });
    }
    await db
      .insert(userBlocks)
      .values({ blockerId: me.id, blockedId: targetId })
      .onConflictDoNothing();
    return res.json({ ok: true });
  } catch (err) {
    console.error('Block error:', err);
    return res.status(500).json({ error: 'No se pudo bloquear al usuario.' });
  }
});

coreRouter.delete('/safety/block/:blockedId', async (req: AuthRequest, res) => {
  try {
    const blockedId = Number(req.params.blockedId);
    await db
      .delete(userBlocks)
      .where(and(eq(userBlocks.blockerId, req.authUser!.id), eq(userBlocks.blockedId, blockedId)));
    return res.json({ ok: true });
  } catch (err) {
    console.error('Unblock error:', err);
    return res.status(500).json({ error: 'No se pudo desbloquear.' });
  }
});

coreRouter.post('/safety/report', async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const { reportedUserId, messageId, reason, details } = req.body || {};
    if (!Number.isInteger(reportedUserId) || !reason) {
      return res.status(400).json({ error: 'Indica el usuario y el motivo del reporte.' });
    }
    const [created] = await db
      .insert(reports)
      .values({
        reporterId: me.id,
        reportedUserId,
        messageId: typeof messageId === 'number' ? messageId : null,
        reason: String(reason).slice(0, 120),
        details: String(details || '').slice(0, 500),
      })
      .returning();
    return res.status(201).json({ report: created });
  } catch (err) {
    console.error('Report error:', err);
    return res.status(500).json({ error: 'No se pudo enviar el reporte.' });
  }
});

coreRouter.get('/safety/reports/mine', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        report: reports,
        reportedAlias: users.alias,
      })
      .from(reports)
      .innerJoin(users, eq(reports.reportedUserId, users.id))
      .where(eq(reports.reporterId, req.authUser!.id))
      .orderBy(desc(reports.createdAt));
    return res.json({ reports: rows });
  } catch (err) {
    console.error('My reports error:', err);
    return res.status(500).json({ error: 'Error cargando tus reportes.' });
  }
});

// 9. Rankings & Hall of Fame (Active separated from Archived/Historical)
coreRouter.get('/rankings', async (req: AuthRequest, res) => {
  try {
    const period = typeof req.query.period === 'string' ? req.query.period : 'historical';
    const scope = typeof req.query.scope === 'string' ? req.query.scope : 'active'; // 'active' | 'all_historical'

    let windowStart: Date | null = null;
    if (period === 'weekly') {
      windowStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    } else if (period === 'monthly') {
      windowStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    }

    const userFilter =
      scope === 'all_historical'
        ? or(eq(users.status, 'approved'), eq(users.status, 'archived'))
        : eq(users.status, 'approved');

    const members = await db.select().from(users).where(userFilter);

    const starRows = await db
      .select({
        userId: starHistory.userId,
        stars: sql<number>`COALESCE(SUM(${starHistory.starsDelta}), 0)::int`,
        activitiesCount: sql<number>`COUNT(*)::int`,
      })
      .from(starHistory)
      .where(
        windowStart
          ? and(eq(starHistory.isRevoked, false), gte(starHistory.awardedAt, windowStart))
          : eq(starHistory.isRevoked, false)
      )
      .groupBy(starHistory.userId);

    const starMap = new Map(
      starRows.map((s) => [s.userId, { stars: Number(s.stars), activitiesCount: Number(s.activitiesCount) }])
    );

    const leaderboard = members
      .map((m) => {
        const periodData = starMap.get(m.id);
        return {
          id: m.id,
          alias: m.alias,
          username: m.username,
          avatarUrl: m.avatarUrl,
          level: m.level,
          status: m.status,
          joinedAt: m.joinedAt,
          totalHistoricalStars: m.starsCount,
          periodStars: windowStart ? periodData?.stars || 0 : m.starsCount,
          activitiesCompleted: periodData?.activitiesCount || 0,
        };
      })
      .sort((a, b) => b.periodStars - a.periodStars || b.activitiesCompleted - a.activitiesCompleted)
      .map((entry, idx) => ({ ...entry, position: idx + 1 }));

    const allBadges = await db.select().from(badges);
    const myBadges = await db
      .select({ badgeId: userBadges.badgeId, awardedAt: userBadges.awardedAt })
      .from(userBadges)
      .where(eq(userBadges.userId, req.authUser!.id));
    const myBadgeMap = new Map(myBadges.map((b) => [b.badgeId, b.awardedAt]));

    return res.json({
      leaderboard,
      badges: allBadges.map((b) => ({
        ...b,
        unlocked: myBadgeMap.has(b.id),
        awardedAt: myBadgeMap.get(b.id) || null,
      })),
    });
  } catch (err) {
    console.error('Rankings error:', err);
    return res.status(500).json({ error: 'Error cargando el ranking.' });
  }
});

// 10. Notifications
coreRouter.get('/notifications', async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    return res.json({ notifications: rows });
  } catch (err) {
    console.error('Notifications error:', err);
    return res.status(500).json({ error: 'Error cargando notificaciones.' });
  }
});

coreRouter.post('/notifications/read-all', async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    return res.json({ ok: true });
  } catch (err) {
    console.error('Read all notifs error:', err);
    return res.status(500).json({ error: 'Error actualizando notificaciones.' });
  }
});

coreRouter.patch('/notifications/:id/read', async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.authUser!.id)));
    return res.json({ ok: true });
  } catch (err) {
    console.error('Read notif error:', err);
    return res.status(500).json({ error: 'Error actualizando notificación.' });
  }
});
