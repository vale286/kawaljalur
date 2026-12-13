import { NextRequest, NextResponse } from 'next/server';
import { getActiveSession } from '@/lib/auth';
import { buildEvaluatedCorridors } from '@/lib/corridors';
import { isSqliteEnabled } from '@/lib/db';
import { getMagmaSnapshot } from '@/lib/magma-client';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function GET(request: NextRequest) {
  try {
    const [snapshot, session] = await Promise.all([getMagmaSnapshot(), getActiveSession()]);
    const { routes, zoneUpdatedAt, samplingStats } = buildEvaluatedCorridors(snapshot);

    const corridorId = request.nextUrl.searchParams.get('corridorId');
    const routeId = request.nextUrl.searchParams.get('routeId');

    let filteredRoutes = routes;
    if (corridorId) {
      filteredRoutes = filteredRoutes.filter((r) => r.corridorId === corridorId);
    }
    if (routeId) {
      filteredRoutes = filteredRoutes.filter((r) => r.routeId === routeId);
    }

    return NextResponse.json({
      source: 'MAGMA Indonesia, PVMBG',
      disclaimer:
        'KawalJalur bukan kanal peringatan resmi PVMBG dan tidak memprediksi bencana. Label segmen adalah klasifikasi internal aplikasi.',
      storageMode: isSqliteEnabled() ? 'sqlite' : 'localStorage',
      serverTime: new Date().toISOString(),
      zoneUpdatedAt,
      samplingStats,
      anyExpired: snapshot.anyExpired,
      anyStale: snapshot.anyStale,
      metas: snapshot.metas,
      session: session ? { username: session.username } : null,
      routes: filteredRoutes,
      volcanoList: snapshot.volcanoList,
      volcanoVar: snapshot.volcanoVar,
      earthquakes: snapshot.earthquakes,
      groundMovements: snapshot.groundMovements,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memuat data overview.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
