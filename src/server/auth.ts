import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { db } from '../db/index.ts';
import { users, sessions } from '../db/schema.ts';
import { and, eq, gt, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';

export const SESSION_COOKIE_NAME = 'playclouw_session';
const SESSION_DAYS = 30;
const INITIAL_ADMIN_EMAIL = 'renatarodriguez0211@gmail.com';

export interface AuthUser {
  id: number;
  uid: string;
  username: string;
  alias: string;
  email: string;
  avatarUrl: string | null;
  bio: string | null;
  role: string;
  status: string;
  hasPassword: boolean;
  starsCount: number;
  level: number;
  xp: number;
  themePreference: string;
  privacyShowActivity: boolean;
  notificationPrefs: Record<string, boolean> | null;
  joinedAt: Date;
}

export interface AuthRequest extends Request {
  authUser?: AuthUser;
}

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return resolve(false);
    const [salt, hexKey] = parts;
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return resolve(false);
      const keyBuf = Buffer.from(hexKey, 'hex');
      if (keyBuf.length !== derivedKey.length) return resolve(false);
      resolve(crypto.timingSafeEqual(keyBuf, derivedKey));
    });
  });
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSessionCookie(userId: number, res: Response): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  await db.insert(sessions).values({
    tokenHash,
    userId,
    expiresAt,
  });

  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    expires: expiresAt,
    path: '/',
  });

  return rawToken;
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export async function resolveUserFromRequest(req: Request): Promise<AuthUser | null> {
  // 1. Check Bearer Firebase ID Token
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const idToken = authHeader.slice('Bearer '.length).trim();
    if (idToken) {
      try {
        const decoded = await adminAuth.verifyIdToken(idToken);
        const [found] = await db.select().from(users).where(eq(users.uid, decoded.uid));
        if (found) {
          return sanitizeUser(found);
        }
        if (decoded.email) {
          const [byEmail] = await db
            .select()
            .from(users)
            .where(eq(users.email, decoded.email.toLowerCase()));
          if (byEmail) {
            return sanitizeUser(byEmail);
          }
        }
      } catch {
        // Invalid Firebase token, fall through to cookie
      }
    }
  }

  // 2. Check HttpOnly session cookie or native X-Session-Token header
  const cookies = parseCookieHeader(req.headers.cookie);
  const headerToken = typeof req.headers['x-session-token'] === 'string' ? req.headers['x-session-token'].trim() : '';
  const rawToken = cookies[SESSION_COOKIE_NAME] || headerToken;
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const [sessionRow] = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())));

  if (!sessionRow) return null;

  const [userRow] = await db.select().from(users).where(eq(users.id, sessionRow.userId));
  if (!userRow) return null;
  return sanitizeUser(userRow);
}

export function sanitizeUser(row: typeof users.$inferSelect): AuthUser {
  return {
    id: row.id,
    uid: row.uid,
    username: row.username,
    alias: row.alias,
    email: row.email,
    avatarUrl: row.avatarUrl,
    bio: row.bio,
    role: row.role,
    status: row.status,
    hasPassword: Boolean(row.passwordHash),
    starsCount: row.starsCount,
    level: row.level,
    xp: row.xp,
    themePreference: row.themePreference,
    privacyShowActivity: row.privacyShowActivity,
    notificationPrefs: row.notificationPrefs as Record<string, boolean> | null,
    joinedAt: row.joinedAt,
  };
}

export async function isInitialAdminCandidate(email: string): Promise<boolean> {
  if (email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const [{ countVal }] = await db
    .select({ countVal: sql<number>`COUNT(*)::int` })
    .from(users);
  return Number(countVal) === 0;
}

export function csrfProtection(req: Request, res: Response, next: NextFunction) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const hasCustomHeader = req.headers['x-requested-with'] === 'PLAYCLOUW';
    const hasBearer = req.headers.authorization?.startsWith('Bearer ');
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;

    let originMatches = false;
    if (origin && host) {
      try {
        originMatches = new URL(origin).host === host;
      } catch {
        originMatches = false;
      }
    }

    if (!hasCustomHeader && !hasBearer && !originMatches) {
      return res.status(403).json({ error: 'Solicitud bloqueada por verificación de seguridad.' });
    }
  }
  next();
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      return res.status(401).json({ error: 'Sesión requerida. Inicia sesión para continuar.' });
    }
    if (user.status === 'suspended') {
      return res.status(403).json({ error: 'Tu cuenta ha sido suspendida por administración.' });
    }
    if (user.status === 'archived') {
      return res.status(403).json({ error: 'Tu cuenta ha sido archivada y ya no tiene acceso.' });
    }
    req.authUser = user;
    next();
  } catch (err) {
    console.error('Auth error:', err);
    return res.status(401).json({ error: 'Error verificando la sesión.' });
  }
}

export async function requireApproved(req: AuthRequest, res: Response, next: NextFunction) {
  await requireAuth(req, res, () => {
    if (req.authUser?.status !== 'approved') {
      return res.status(403).json({
        error: 'Tu solicitud de acceso está pendiente de aprobación por administración.',
        code: 'PENDING_APPROVAL',
      });
    }
    next();
  });
}

export async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  await requireApproved(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      return res.status(403).json({ error: 'Acceso restringido únicamente a administración.' });
    }
    next();
  });
}
