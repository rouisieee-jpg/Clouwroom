import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../db/index.ts';
import {
  users,
  invites,
  sessions,
  passwordResets,
  notifications,
  defaultNotificationPrefs,
} from '../db/schema.ts';
import { and, desc, eq, gt, isNull, ne, or, sql } from 'drizzle-orm';
import {
  AuthRequest,
  clearSessionCookie,
  createSessionCookie,
  hashPassword,
  hashToken,
  isInitialAdminCandidate,
  parseCookieHeader,
  requireAuth,
  resolveUserFromRequest,
  sanitizeUser,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from './auth.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { ensureInitialTeamData, ensureUserInDefaultChats } from './seed.ts';
import { realtimeHub } from './realtimeHub.ts';

export const authRouter = Router();

const deviceLinkAttempts = new Map<string, { count: number; resetAt: number }>();

function checkDeviceLinkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = deviceLinkAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    deviceLinkAttempts.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 8) {
    return false;
  }
  entry.count += 1;
  return true;
}

function validateSafeImageUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/') && trimmed.length <= 600_000) {
    return trimmed;
  }
  if (trimmed.startsWith('/src/assets/images/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return trimmed;
  } catch {
    return null;
  }
  return null;
}

authRouter.post('/register', async (req, res) => {
  try {
    await ensureInitialTeamData();
    const { username, alias, email, password, avatarUrl, inviteCode } = req.body || {};

    const cleanUsername = String(username || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
    const cleanAlias = String(alias || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');
    const cleanInvite = String(inviteCode || '').trim().toUpperCase();

    if (cleanUsername.length < 3 || cleanUsername.length > 24) {
      return res.status(400).json({ error: 'El nombre de usuario debe tener entre 3 y 24 caracteres.' });
    }
    if (cleanAlias.length < 2 || cleanAlias.length > 32) {
      return res.status(400).json({ error: 'El alias debe tener entre 2 y 32 caracteres.' });
    }
    if (!cleanEmail.includes('@') || cleanEmail.length < 5) {
      return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
    }
    if (rawPassword.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    }

    const [existingByEmail] = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, cleanEmail));

    if (existingByEmail) {
      if (!existingByEmail.passwordHash) {
        return res.status(409).json({
          code: 'GOOGLE_ACCOUNT_NEEDS_PASSWORD',
          error:
            'Tu correo ya está registrado con Google y aún no tiene contraseña. En la web entra con "Continuar con Google" y ve a Mi perfil → Ajustes para crear tu contraseña, vincular tu APK o empezar de cero.',
        });
      }
      return res.status(409).json({
        code: 'ACCOUNT_EXISTS',
        error:
          'Este correo ya tiene una cuenta en PLAYCLOUW. Cambia a la pestaña "Iniciar sesión" e ingresa con tu correo y contraseña.',
      });
    }

    const [existingByUsername] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, cleanUsername));

    if (existingByUsername) {
      return res.status(409).json({
        error: 'Ese nombre de usuario ya está registrado. Elige otro o usa "Iniciar sesión".',
      });
    }

    const isAdmin = await isInitialAdminCandidate(cleanEmail);
    let assignedStatus: 'approved' | 'pending' = isAdmin ? 'approved' : 'pending';
    let usedInviteId: number | null = null;

    if (!isAdmin && cleanInvite) {
      const [inviteRow] = await db
        .select()
        .from(invites)
        .where(and(eq(invites.code, cleanInvite), eq(invites.isActive, true)));

      if (!inviteRow) {
        return res.status(400).json({ error: 'El código de invitación no es válido o fue desactivado.' });
      }
      if (inviteRow.expiresAt && inviteRow.expiresAt < new Date()) {
        return res.status(400).json({ error: 'El código de invitación ha expirado.' });
      }
      if (inviteRow.usesCount >= inviteRow.maxUses) {
        return res.status(400).json({ error: 'Este código alcanzó el límite máximo de usos.' });
      }
      usedInviteId = inviteRow.id;
      if (inviteRow.autoApprove) {
        assignedStatus = 'approved';
      }
    }

    const passwordHash = await hashPassword(rawPassword);
    const safeAvatar = validateSafeImageUrl(avatarUrl);
    const uid = `local_${crypto.randomUUID()}`;

    const [created] = await db
      .insert(users)
      .values({
        uid,
        username: cleanUsername,
        alias: cleanAlias,
        email: cleanEmail,
        passwordHash,
        avatarUrl: safeAvatar,
        role: isAdmin ? 'admin' : 'member',
        status: assignedStatus,
        inviteCodeUsed: cleanInvite || null,
        notificationPrefs: defaultNotificationPrefs,
      })
      .returning();

    if (usedInviteId) {
      await db
        .update(invites)
        .set({ usesCount: sql`${invites.usesCount} + 1` })
        .where(eq(invites.id, usedInviteId));
    }

    if (assignedStatus === 'pending') {
      // Notify admins of new access request
      const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin'));
      for (const adm of admins) {
        await db.insert(notifications).values({
          userId: adm.id,
          type: 'new_activity',
          title: 'Nueva solicitud de acceso',
          body: `${cleanAlias} (@${cleanUsername}) solicitó unirse al equipo.`,
          linkTarget: 'admin:members',
        });
      }
    }

    if (assignedStatus === 'approved') {
      await ensureUserInDefaultChats(created.id);
    }

    const rawToken = await createSessionCookie(created.id, res);
    const isCapacitor = req.headers['x-client-platform'] === 'capacitor';
    return res.status(201).json({
      user: sanitizeUser(created),
      pendingApproval: assignedStatus !== 'approved',
      ...(isCapacitor ? { sessionToken: rawToken } : {}),
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'No se pudo completar el registro.' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    await ensureInitialTeamData();
    const { identifier, password } = req.body || {};
    const cleanId = String(identifier || '').trim().toLowerCase().replace(/^@+/, '');
    const rawPassword = String(password || '');

    if (!cleanId || !rawPassword) {
      return res.status(400).json({ error: 'Ingresa tu correo/usuario y contraseña.' });
    }

    const [userRow] = await db
      .select()
      .from(users)
      .where(or(eq(users.email, cleanId), eq(users.username, cleanId)));

    if (!userRow) {
      return res.status(401).json({ error: 'Credenciales incorrectas.' });
    }

    if (!userRow.passwordHash) {
      return res.status(401).json({
        code: 'GOOGLE_ACCOUNT_NEEDS_PASSWORD',
        error:
          'Esta cuenta se inició con Google y aún no tiene contraseña. Usa "Recuperar" para crear una contraseña o créala en la web desde Mi perfil → Ajustes.',
      });
    }

    const valid = await verifyPassword(rawPassword, userRow.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Credenciales incorrectas.' });
    }

    if (userRow.status === 'suspended') {
      return res.status(403).json({ error: 'Tu cuenta fue suspendida por administración.' });
    }
    if (userRow.status === 'archived') {
      return res.status(403).json({ error: 'Esta cuenta fue archivada y ya no tiene acceso al equipo.' });
    }

    await db.update(users).set({ lastActiveAt: new Date() }).where(eq(users.id, userRow.id));
    if (userRow.status === 'approved') {
      await ensureUserInDefaultChats(userRow.id);
    }
    const rawToken = await createSessionCookie(userRow.id, res);
    const isCapacitor = req.headers['x-client-platform'] === 'capacitor';

    return res.json({
      user: sanitizeUser(userRow),
      pendingApproval: userRow.status !== 'approved',
      ...(isCapacitor ? { sessionToken: rawToken } : {}),
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'No se pudo iniciar sesión.' });
  }
});

authRouter.post('/google', async (req, res) => {
  try {
    await ensureInitialTeamData();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token de Google requerido.' });
    }
    const idToken = authHeader.slice('Bearer '.length).trim();
    const decoded = await adminAuth.verifyIdToken(idToken);

    const email = (decoded.email || '').toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'La cuenta de Google no incluye un correo válido.' });
    }

    const { inviteCode, alias, username } = req.body || {};
    const cleanInvite = String(inviteCode || '').trim().toUpperCase();

    const [existing] = await db
      .select()
      .from(users)
      .where(or(eq(users.uid, decoded.uid), eq(users.email, email)));

    if (existing) {
      if (existing.status === 'suspended') {
        return res.status(403).json({ error: 'Tu cuenta fue suspendida por administración.' });
      }
      if (existing.status === 'archived') {
        return res.status(403).json({ error: 'Tu cuenta fue archivada.' });
      }
      // Link UID if needed
      if (existing.uid !== decoded.uid) {
        await db.update(users).set({ uid: decoded.uid, lastActiveAt: new Date() }).where(eq(users.id, existing.id));
      } else {
        await db.update(users).set({ lastActiveAt: new Date() }).where(eq(users.id, existing.id));
      }
      if (existing.status === 'approved') {
        await ensureUserInDefaultChats(existing.id);
      }
      const rawToken = await createSessionCookie(existing.id, res);
      const isCapacitor = req.headers['x-client-platform'] === 'capacitor';
      return res.json({
        user: sanitizeUser(existing),
        pendingApproval: existing.status !== 'approved',
        ...(isCapacitor ? { sessionToken: rawToken } : {}),
      });
    }

    // Create new Google-backed team member
    const isAdmin = await isInitialAdminCandidate(email);
    let assignedStatus: 'approved' | 'pending' = isAdmin ? 'approved' : 'pending';
    let usedInviteId: number | null = null;

    if (!isAdmin && cleanInvite) {
      const [inviteRow] = await db
        .select()
        .from(invites)
        .where(and(eq(invites.code, cleanInvite), eq(invites.isActive, true)));

      if (!inviteRow) {
        return res.status(400).json({ error: 'Código de invitación inválido.' });
      }
      if (inviteRow.expiresAt && inviteRow.expiresAt < new Date()) {
        return res.status(400).json({ error: 'Código de invitación expirado.' });
      }
      if (inviteRow.usesCount >= inviteRow.maxUses) {
        return res.status(400).json({ error: 'El código alcanzó su límite de usos.' });
      }
      usedInviteId = inviteRow.id;
      if (inviteRow.autoApprove) assignedStatus = 'approved';
    }

    const baseUsername = (
      String(username || '').trim().toLowerCase() ||
      email.split('@')[0]
    )
      .replace(/[^a-z0-9_.-]/g, '')
      .slice(0, 18) || 'integrante';

    const uniqueUsername = `${baseUsername}_${crypto.randomBytes(2).toString('hex')}`;
    const finalAlias = String(alias || decoded.name || baseUsername).trim().slice(0, 32);

    const [created] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        username: uniqueUsername,
        alias: finalAlias,
        email,
        avatarUrl: decoded.picture || null,
        role: isAdmin ? 'admin' : 'member',
        status: assignedStatus,
        inviteCodeUsed: cleanInvite || null,
        notificationPrefs: defaultNotificationPrefs,
      })
      .returning();

    if (usedInviteId) {
      await db
        .update(invites)
        .set({ usesCount: sql`${invites.usesCount} + 1` })
        .where(eq(invites.id, usedInviteId));
    }

    if (assignedStatus === 'approved') {
      await ensureUserInDefaultChats(created.id);
    }

    const rawToken = await createSessionCookie(created.id, res);
    const isCapacitor = req.headers['x-client-platform'] === 'capacitor';
    return res.status(201).json({
      user: sanitizeUser(created),
      pendingApproval: assignedStatus !== 'approved',
      ...(isCapacitor ? { sessionToken: rawToken } : {}),
    });
  } catch (err) {
    console.error('Google auth error:', err);
    return res.status(401).json({ error: 'No se pudo verificar la cuenta de Google.' });
  }
});

authRouter.post('/logout', async (req, res) => {
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const headerToken = typeof req.headers['x-session-token'] === 'string' ? req.headers['x-session-token'].trim() : '';
    const rawToken = cookies[SESSION_COOKIE_NAME] || headerToken;
    if (rawToken) {
      await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(rawToken)));
    }
    clearSessionCookie(res);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Logout error:', err);
    clearSessionCookie(res);
    return res.json({ ok: true });
  }
});

authRouter.get('/me', async (req, res) => {
  try {
    await ensureInitialTeamData();
    const user = await resolveUserFromRequest(req);
    if (!user) {
      return res.json({ user: null });
    }
    const [{ unreadCount }] = await db
      .select({ unreadCount: sql<number>`COUNT(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false)));

    return res.json({
      user,
      unreadNotifications: Number(unreadCount ?? 0),
    });
  } catch (err) {
    console.error('Me endpoint error:', err);
    return res.json({ user: null });
  }
});

// Submit invite code while waiting in pending approval state
authRouter.post('/redeem-invite', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const cleanInvite = String(req.body?.inviteCode || '').trim().toUpperCase();
    if (!cleanInvite) {
      return res.status(400).json({ error: 'Ingresa un código de invitación.' });
    }

    const [inviteRow] = await db
      .select()
      .from(invites)
      .where(and(eq(invites.code, cleanInvite), eq(invites.isActive, true)));

    if (!inviteRow) {
      return res.status(400).json({ error: 'Código de invitación inválido.' });
    }
    if (inviteRow.expiresAt && inviteRow.expiresAt < new Date()) {
      return res.status(400).json({ error: 'El código ha expirado.' });
    }
    if (inviteRow.usesCount >= inviteRow.maxUses) {
      return res.status(400).json({ error: 'Código sin usos disponibles.' });
    }

    const newStatus = inviteRow.autoApprove ? 'approved' : user.status;
    const [updated] = await db
      .update(users)
      .set({ status: newStatus, inviteCodeUsed: cleanInvite })
      .where(eq(users.id, user.id))
      .returning();

    await db
      .update(invites)
      .set({ usesCount: sql`${invites.usesCount} + 1` })
      .where(eq(invites.id, inviteRow.id));

    if (newStatus === 'approved') {
      await ensureUserInDefaultChats(updated.id);
    }

    return res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    console.error('Redeem invite error:', err);
    return res.status(500).json({ error: 'Error al validar la invitación.' });
  }
});

// Password reset request & confirmation (team-safe recovery flow)
authRouter.post('/password-reset/request', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'Ingresa tu correo electrónico.' });
    }
    const [target] = await db.select().from(users).where(eq(users.email, email));
    if (target) {
      const code = String(crypto.randomInt(100000, 999999));
      await db.insert(passwordResets).values({
        userId: target.id,
        codeHash: hashToken(code),
        expiresAt: new Date(Date.now() + 20 * 60 * 1000),
      });
      // Notify admins in real time & store recovery notice so admins can read and share the 6-digit code
      const admins = await db
        .select({ id: users.id })
        .from(users)
        .where(or(eq(users.role, 'admin'), eq(users.role, 'moderator')));

      for (const adm of admins) {
        const [notif] = await db
          .insert(notifications)
          .values({
            userId: adm.id,
            type: 'password_reset',
            title: `Recuperación solicitada (${target.alias})`,
            body: `Código temporal para ${target.email} (@${target.username}): ${code} (expira en 20 min).`,
            linkTarget: 'admin:members',
          })
          .returning();
        if (notif) {
          realtimeHub.sendToUser(adm.id, 'notification:new', { notification: notif });
        }
      }
    }
    return res.json({
      ok: true,
      message:
        'Código de recuperación generado y enviado a las notificaciones y al Panel de administración. Pídelo a un administrador para completar el cambio.',
    });
  } catch (err) {
    console.error('Password reset request error:', err);
    return res.status(500).json({ error: 'Error procesando la solicitud.' });
  }
});

authRouter.post('/password-reset/confirm', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!email || !code || newPassword.length < 6) {
      return res.status(400).json({ error: 'Completa correo, código y contraseña (mínimo 6 caracteres).' });
    }

    const [target] = await db.select().from(users).where(eq(users.email, email));
    if (!target) {
      return res.status(400).json({ error: 'Código inválido o expirado.' });
    }

    const [resetRow] = await db
      .select()
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.userId, target.id),
          eq(passwordResets.codeHash, hashToken(code)),
          isNull(passwordResets.usedAt),
          gt(passwordResets.expiresAt, new Date())
        )
      )
      .orderBy(desc(passwordResets.createdAt));

    if (!resetRow) {
      return res.status(400).json({ error: 'Código inválido o expirado.' });
    }

    const newHash = await hashPassword(newPassword);
    await db.update(users).set({ passwordHash: newHash }).where(eq(users.id, target.id));
    await db.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.id, resetRow.id));

    return res.json({ ok: true, message: 'Contraseña actualizada correctamente.' });
  } catch (err) {
    console.error('Password reset confirm error:', err);
    return res.status(500).json({ error: 'No se pudo actualizar la contraseña.' });
  }
});

authRouter.patch('/profile/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const current = req.authUser!;
    const {
      username,
      alias,
      bio,
      avatarUrl,
      themePreference,
      privacyShowActivity,
      notificationPrefs,
      newPassword,
    } = req.body || {};

    const updateValues: Partial<typeof users.$inferInsert> = {};

    if (typeof username === 'string') {
      const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
      if (cleanUsername.length < 3 || cleanUsername.length > 24) {
        return res.status(400).json({
          error: 'El nombre de usuario debe tener entre 3 y 24 caracteres (letras, números, ., _ o -).',
        });
      }
      if (cleanUsername !== current.username) {
        const dup = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.username, cleanUsername), ne(users.id, current.id)));
        if (dup.length > 0) {
          return res.status(409).json({ error: 'Ese nombre de usuario ya está en uso.' });
        }
      }
      updateValues.username = cleanUsername;
    }

    if (typeof alias === 'string') {
      const cleanAlias = alias.trim();
      if (cleanAlias.length < 2 || cleanAlias.length > 32) {
        return res.status(400).json({ error: 'El alias debe tener entre 2 y 32 caracteres.' });
      }
      updateValues.alias = cleanAlias;
    }

    if (typeof bio === 'string') {
      updateValues.bio = bio.trim().slice(0, 240);
    }
    if (avatarUrl !== undefined) {
      updateValues.avatarUrl = avatarUrl ? validateSafeImageUrl(avatarUrl) : null;
    }
    if (themePreference === 'light' || themePreference === 'dark') {
      updateValues.themePreference = themePreference;
    }
    if (typeof privacyShowActivity === 'boolean') {
      updateValues.privacyShowActivity = privacyShowActivity;
    }
    if (notificationPrefs && typeof notificationPrefs === 'object') {
      updateValues.notificationPrefs = {
        ...defaultNotificationPrefs,
        ...current.notificationPrefs,
        ...notificationPrefs,
      };
    }
    let passwordUpdated = false;
    if (typeof newPassword === 'string' && newPassword.length > 0) {
      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
      }
      updateValues.passwordHash = await hashPassword(newPassword);
      passwordUpdated = true;
    }

    if (Object.keys(updateValues).length === 0) {
      return res.json({ user: current, passwordUpdated: false });
    }

    const [updated] = await db
      .update(users)
      .set(updateValues)
      .where(eq(users.id, current.id))
      .returning();

    const sanitized = sanitizeUser(updated);
    realtimeHub.sendToUser(current.id, 'profile:updated', { user: sanitized });
    return res.json({ user: sanitized, passwordUpdated });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'No se pudo actualizar tu perfil.' });
  }
});

// Multi-device session visibility & simultaneous Web + APK linking
authRouter.get('/sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const current = req.authUser!;
    const cookies = parseCookieHeader(req.headers.cookie);
    const headerToken = typeof req.headers['x-session-token'] === 'string' ? req.headers['x-session-token'].trim() : '';
    const currentRaw = cookies[SESSION_COOKIE_NAME] || headerToken;
    const currentHash = currentRaw ? hashToken(currentRaw) : null;

    const rows = await db
      .select({
        id: sessions.id,
        tokenHash: sessions.tokenHash,
        createdAt: sessions.createdAt,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .where(and(eq(sessions.userId, current.id), gt(sessions.expiresAt, new Date())))
      .orderBy(desc(sessions.createdAt));

    return res.json({
      activeCount: rows.length,
      sessions: rows.map((r) => ({
        id: r.id,
        isCurrent: Boolean(currentHash && r.tokenHash === currentHash),
        createdAt: r.createdAt,
        expiresAt: r.expiresAt,
      })),
    });
  } catch (err) {
    console.error('List sessions error:', err);
    return res.status(500).json({ error: 'No se pudieron consultar tus sesiones activas.' });
  }
});

authRouter.post('/device-link/create', requireAuth, async (req: AuthRequest, res) => {
  try {
    const current = req.authUser!;
    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await db.insert(passwordResets).values({
      userId: current.id,
      codeHash: hashToken(`link:${code}`),
      expiresAt,
    });

    return res.json({
      code,
      email: current.email,
      expiresInMinutes: 10,
    });
  } catch (err) {
    console.error('Device link create error:', err);
    return res.status(500).json({ error: 'No se pudo generar el código de vinculación.' });
  }
});

authRouter.post('/device-link/exchange', async (req, res) => {
  try {
    await ensureInitialTeamData();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();

    if (!email || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Ingresa tu correo y el código de 6 dígitos.' });
    }

    const rateKey = `${req.ip || 'unknown'}:${email}`;
    if (!checkDeviceLinkRateLimit(rateKey)) {
      return res.status(429).json({
        error: 'Demasiados intentos seguidos. Espera unos minutos o genera un código nuevo.',
      });
    }

    const [target] = await db.select().from(users).where(eq(users.email, email));
    if (!target) {
      return res.status(401).json({ error: 'Código inválido o expirado.' });
    }

    if (target.status === 'suspended') {
      return res.status(403).json({ error: 'Tu cuenta fue suspendida por administración.' });
    }
    if (target.status === 'archived') {
      return res.status(403).json({ error: 'Esta cuenta fue archivada.' });
    }

    const [linkRow] = await db
      .select()
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.userId, target.id),
          eq(passwordResets.codeHash, hashToken(`link:${code}`)),
          isNull(passwordResets.usedAt),
          gt(passwordResets.expiresAt, new Date())
        )
      )
      .orderBy(desc(passwordResets.createdAt));

    if (!linkRow) {
      return res.status(401).json({ error: 'Código de vinculación inválido o expirado.' });
    }

    const consumed = await db
      .update(passwordResets)
      .set({ usedAt: new Date() })
      .where(and(eq(passwordResets.id, linkRow.id), isNull(passwordResets.usedAt)))
      .returning({ id: passwordResets.id });

    if (consumed.length === 0) {
      return res.status(401).json({ error: 'Este código ya fue utilizado. Genera uno nuevo.' });
    }

    await db.update(users).set({ lastActiveAt: new Date() }).where(eq(users.id, target.id));
    if (target.status === 'approved') {
      await ensureUserInDefaultChats(target.id);
    }

    const rawToken = await createSessionCookie(target.id, res);
    const isCapacitor = req.headers['x-client-platform'] === 'capacitor';

    return res.json({
      user: sanitizeUser(target),
      pendingApproval: target.status !== 'approved',
      ...(isCapacitor ? { sessionToken: rawToken } : {}),
    });
  } catch (err) {
    console.error('Device link exchange error:', err);
    return res.status(500).json({ error: 'No se pudo vincular este dispositivo.' });
  }
});

authRouter.delete('/account/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const current = req.authUser!;
    const confirmText = String(req.body?.confirmText || '').trim().toUpperCase();
    if (confirmText !== 'ELIMINAR') {
      return res.status(400).json({
        error: 'Escribe ELIMINAR para confirmar la eliminación definitiva de tu cuenta.',
      });
    }

    await db.delete(sessions).where(eq(sessions.userId, current.id));
    await db.delete(users).where(eq(users.id, current.id));

    clearSessionCookie(res);
    return res.json({
      ok: true,
      message: 'Tu cuenta fue eliminada. Ya puedes crear una nueva incluso con el mismo correo.',
    });
  } catch (err) {
    console.error('Delete account error:', err);
    return res.status(500).json({ error: 'No se pudo eliminar tu cuenta. Intenta nuevamente.' });
  }
});
