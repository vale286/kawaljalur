import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { getDb, isSqliteEnabled } from './db';
import { getServerEnv } from './env';

const COOKIE_NAME = 'kj_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam
const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 menit
const LOCKOUT_MS = 15 * 60 * 1000; // 15 menit

interface AttemptRecord {
  fail_count: number;
  first_fail_at: number;
  locked_until: number;
}

const memoryAttempts = new Map<string, AttemptRecord>();

export interface SessionPayload {
  username: string;
  exp: number;
}

function getSigningSecret(): string {
  const { sessionSecret } = getServerEnv();
  if (sessionSecret && sessionSecret.length >= 16) return sessionSecret;
  throw new Error('SESSION_SECRET belum dikonfigurasi pada environment variable.');
}

function signToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [data, sig] = parts;
    const expected = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.username || typeof payload.exp !== 'number' || Date.now() > payload.exp) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function constantTimeCompare(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

export function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();

  if (!isSqliteEnabled()) {
    const row = memoryAttempts.get(ip);
    if (!row) return { allowed: true, retryAfterSec: 0 };
    if (row.locked_until > now) {
      return { allowed: false, retryAfterSec: Math.ceil((row.locked_until - now) / 1000) };
    }
    if (now - row.first_fail_at > ATTEMPT_WINDOW_MS) {
      memoryAttempts.delete(ip);
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  const db = getDb();
  const row = db
    .prepare('SELECT fail_count, first_fail_at, locked_until FROM login_attempts WHERE ip = ?')
    .get(ip) as AttemptRecord | undefined;

  if (!row) return { allowed: true, retryAfterSec: 0 };

  if (row.locked_until > now) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((row.locked_until - now) / 1000),
    };
  }

  if (now - row.first_fail_at > ATTEMPT_WINDOW_MS) {
    db.prepare('DELETE FROM login_attempts WHERE ip = ?').run(ip);
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(ip: string): void {
  const now = Date.now();

  if (!isSqliteEnabled()) {
    const row = memoryAttempts.get(ip);
    if (!row || now - row.first_fail_at > ATTEMPT_WINDOW_MS) {
      memoryAttempts.set(ip, { fail_count: 1, first_fail_at: now, locked_until: 0 });
      return;
    }
    const nextCount = row.fail_count + 1;
    const lockedUntil = nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0;
    memoryAttempts.set(ip, { ...row, fail_count: nextCount, locked_until: lockedUntil });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT fail_count, first_fail_at FROM login_attempts WHERE ip = ?')
    .get(ip) as { fail_count: number; first_fail_at: number } | undefined;

  if (!row || now - row.first_fail_at > ATTEMPT_WINDOW_MS) {
    db.prepare(
      'INSERT OR REPLACE INTO login_attempts (ip, fail_count, first_fail_at, locked_until) VALUES (?, 1, ?, 0)'
    ).run(ip, now);
    return;
  }

  const nextCount = row.fail_count + 1;
  const lockedUntil = nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_MS : 0;
  db.prepare('UPDATE login_attempts SET fail_count = ?, locked_until = ? WHERE ip = ?').run(
    nextCount,
    lockedUntil,
    ip
  );
}

export function clearLoginFailures(ip: string): void {
  if (!isSqliteEnabled()) {
    memoryAttempts.delete(ip);
    return;
  }
  const db = getDb();
  db.prepare('DELETE FROM login_attempts WHERE ip = ?').run(ip);
}

export function verifyDemoCredentials(username: string, password: string): boolean {
  const { demoUser, demoPassword } = getServerEnv();
  if (!demoUser || !demoPassword) return false;
  return constantTimeCompare(username.trim(), demoUser) && constantTimeCompare(password, demoPassword);
}

export function createSessionCookieValue(username: string): {
  name: string;
  value: string;
  maxAgeSec: number;
} {
  const exp = Date.now() + SESSION_TTL_MS;
  return {
    name: COOKIE_NAME,
    value: signToken({ username, exp }),
    maxAgeSec: Math.floor(SESSION_TTL_MS / 1000),
  };
}

export async function getActiveSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

export { COOKIE_NAME };
