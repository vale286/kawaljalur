import { NextResponse } from 'next/server';
import { COOKIE_NAME, getActiveSession } from '@/lib/auth';

export async function GET() {
  const session = await getActiveSession();
  return NextResponse.json({
    authenticated: Boolean(session),
    username: session?.username ?? null,
  });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_NAME, '', { path: '/', maxAge: 0 });
  return res;
}

