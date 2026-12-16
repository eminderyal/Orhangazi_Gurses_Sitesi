import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  getAuthSetting,
  getAuthSettingsBatch,
  getSiteConfig,
  hasPersistentCloudStore,
  isEphemeralRuntime,
  setAuthSettingsBatch,
  type SiteConfig,
} from './db.ts';

export type UserRole = 'resident' | 'admin';

export interface AuthSession {
  role: UserRole;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthSession;
}

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_SECONDS = 12 * 60 * 60;

// In-memory brute-force protection for passcode attempts
const attemptMap = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 12;
const WINDOW_MS = 5 * 60 * 1000;

export function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSeconds?: number } {
  const now = Date.now();
  const entry = attemptMap.get(ip);
  if (!entry || now > entry.resetAt) {
    return { allowed: true };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true };
}

export function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const entry = attemptMap.get(ip);
  if (!entry || now > entry.resetAt) {
    attemptMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearFailedLogins(ip: string): void {
  attemptMap.delete(ip);
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyScryptHash(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const candidate = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function timingSafeTextMatch(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function getAuthStatus(): Promise<{
  needsSetup: boolean;
  adminConfigured: boolean;
  residentConfigured: boolean;
  adminEnvManaged: boolean;
  residentEnvManaged: boolean;
  ephemeralRuntime: boolean;
  cloudStoreActive: boolean;
  siteConfig: SiteConfig;
}> {
  const adminEnv = Boolean(process.env.ADMIN_PASSCODE?.trim());
  const residentEnv = Boolean(process.env.RESIDENT_PASSCODE?.trim());
  const settings = await getAuthSettingsBatch();
  const adminDb = Boolean(settings.admin_hash);
  const residentDb = Boolean(settings.resident_hash);

  const adminConfigured = adminEnv || adminDb;
  const residentConfigured = residentEnv || residentDb;

  return {
    needsSetup: !adminConfigured || !residentConfigured,
    adminConfigured,
    residentConfigured,
    adminEnvManaged: adminEnv,
    residentEnvManaged: residentEnv,
    ephemeralRuntime: isEphemeralRuntime(),
    cloudStoreActive: hasPersistentCloudStore(),
    siteConfig: await getSiteConfig(),
  };
}

export async function setupInitialPasscodes(
  adminPasscode: string,
  residentPasscode: string,
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (adminPasscode.length < 6) {
    return { ok: false, error: 'Yönetim şifresi en az 6 karakter olmalıdır.', status: 400 };
  }
  if (residentPasscode.length < 4) {
    return { ok: false, error: 'Site sakini şifresi en az 4 karakter olmalıdır.', status: 400 };
  }
  if (adminPasscode === residentPasscode) {
    return { ok: false, error: 'Yönetim şifresi ile site sakini şifresi aynı olamaz.', status: 400 };
  }

  const status = await getAuthStatus();
  if (!status.needsSetup) {
    return { ok: false as const, error: 'İlk kurulum zaten tamamlanmış.', status: 409 };
  }
  const updates: Record<string, string> = {};
  if (!status.adminConfigured) {
    updates.admin_hash = hashPasscode(adminPasscode);
  }
  if (!status.residentConfigured) {
    updates.resident_hash = hashPasscode(residentPasscode);
  }
  if (Object.keys(updates).length > 0) {
    await setAuthSettingsBatch(updates);
  }
  return { ok: true as const };
}

export async function verifyRolePasscode(role: UserRole, passcode: string): Promise<boolean> {
  if (!passcode) return false;

  if (role === 'admin') {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      return timingSafeTextMatch(passcode, envPass);
    }
    const dbHash = await getAuthSetting('admin_hash');
    return dbHash ? verifyScryptHash(passcode, dbHash) : false;
  }

  const envResidentPass = process.env.RESIDENT_PASSCODE?.trim();
  if (envResidentPass) {
    return timingSafeTextMatch(passcode, envResidentPass);
  }
  const dbResidentHash = await getAuthSetting('resident_hash');
  return dbResidentHash ? verifyScryptHash(passcode, dbResidentHash) : false;
}

export function signSessionToken(role: UserRole): { token: string; expiresAt: number } {
  const now = Math.floor(Date.now() / 1000);
  const payload: AuthSession = {
    role,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encodedPayload).digest('base64url');
  return {
    token: `${encodedPayload}.${sig}`,
    expiresAt: payload.exp * 1000,
  };
}

export function verifySessionToken(token: string): AuthSession | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as AuthSession;
    if (payload.role !== 'admin' && payload.role !== 'resident') return null;
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Oturum açmanız gerekiyor.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Oturum süresi dolmuş veya geçersiz.' });
    return;
  }
  req.auth = session;
  next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.auth?.role !== 'admin') {
      res.status(403).json({ error: 'Bu işlem için site yönetimi yetkisi gereklidir.' });
      return;
    }
    next();
  });
}
