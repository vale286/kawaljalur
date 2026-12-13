import { NextRequest, NextResponse } from 'next/server';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  createSessionCookieValue,
  recordLoginFailure,
  verifyDemoCredentials,
} from '@/lib/auth';

function getClientIp(request: NextRequest): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() || '127.0.0.1';
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkLoginRateLimit(ip);

  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${limit.retryAfterSec} detik.`,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSec) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Format JSON tidak valid.' }, { status: 400 });
  }

  const username =
    body && typeof body === 'object' && 'username' in body && typeof body.username === 'string'
      ? body.username.trim()
      : '';
  const password =
    body && typeof body === 'object' && 'password' in body && typeof body.password === 'string'
      ? body.password
      : '';

  if (!username || username.length > 64 || !password || password.length > 128) {
    return NextResponse.json({ error: 'Nama pengguna dan kata sandi wajib diisi.' }, { status: 400 });
  }

  if (!verifyDemoCredentials(username, password)) {
    recordLoginFailure(ip);
    return NextResponse.json({ error: 'Nama pengguna atau kata sandi salah.' }, { status: 401 });
  }

  clearLoginFailures(ip);
  const cookie = createSessionCookieValue(username);
  const isHttps = request.headers.get('x-forwarded-proto') === 'https';

  const res = NextResponse.json({ ok: true, username });
  res.cookies.set(cookie.name, cookie.value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: cookie.maxAgeSec,
  });

  return res;
}

