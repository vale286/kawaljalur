import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getActiveSession } from '@/lib/auth';
import { getDb, isSqliteEnabled } from '@/lib/db';
import type { ShipmentRecord } from '@/lib/types';

const VALID_ROUTES_BY_CORRIDOR: Record<string, string[]> = {
  'jakarta-bandung': ['jkt-bdg-cipularang', 'jkt-bdg-puncak'],
  'yogya-semarang': ['yog-smg-magelang', 'yog-smg-boyolali'],
  'padang-bukittinggi': ['pdg-bkt-lembahanai', 'pdg-bkt-malalak'],
};

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!isSqliteEnabled()) {
    return NextResponse.json({ storageMode: 'localStorage', shipments: [] });
  }

  const db = getDb();
  const rows = db
    .prepare(
      'SELECT id, corridor_id, route_id, cargo_type, departure_at, notes, created_by, created_at FROM shipments ORDER BY created_at DESC'
    )
    .all() as Array<{
    id: string;
    corridor_id: string;
    route_id: string;
    cargo_type: string;
    departure_at: string;
    notes: string;
    created_by: string;
    created_at: string;
  }>;

  const shipments: ShipmentRecord[] = rows.map((r) => ({
    id: r.id,
    corridorId: r.corridor_id,
    routeId: r.route_id,
    cargoType: r.cargo_type,
    departureAt: r.departure_at,
    notes: r.notes,
    createdBy: r.created_by,
    createdAt: r.created_at,
  }));

  return NextResponse.json({ storageMode: 'sqlite', shipments });
}

export async function POST(request: NextRequest) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json(
      { error: 'Silakan login sebagai dispatcher terlebih dahulu untuk menambah shipment.' },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Format JSON tidak valid.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Payload tidak valid.' }, { status: 400 });
  }

  const b = body as Record<string, unknown>;
  const corridorId = typeof b.corridorId === 'string' ? b.corridorId.trim() : '';
  const routeId = typeof b.routeId === 'string' ? b.routeId.trim() : '';
  const cargoType = typeof b.cargoType === 'string' ? b.cargoType.trim() : '';
  const departureAt = typeof b.departureAt === 'string' ? b.departureAt.trim() : '';
  const notes = typeof b.notes === 'string' ? b.notes.trim().slice(0, 500) : '';

  const allowedRoutes = VALID_ROUTES_BY_CORRIDOR[corridorId];
  if (!allowedRoutes || !allowedRoutes.includes(routeId)) {
    return NextResponse.json({ error: 'Koridor atau rute tidak valid.' }, { status: 400 });
  }

  if (cargoType.length < 2 || cargoType.length > 100) {
    return NextResponse.json({ error: 'Jenis barang harus 2–100 karakter.' }, { status: 400 });
  }

  const parsedDate = Date.parse(departureAt);
  if (!departureAt || Number.isNaN(parsedDate)) {
    return NextResponse.json({ error: 'Jadwal keberangkatan tidak valid.' }, { status: 400 });
  }

  const record: ShipmentRecord = {
    id: `SHP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    corridorId,
    routeId,
    cargoType,
    departureAt,
    notes,
    createdBy: session.username,
    createdAt: new Date().toISOString(),
  };

  if (isSqliteEnabled()) {
    const db = getDb();
    db.prepare(
      'INSERT INTO shipments (id, corridor_id, route_id, cargo_type, departure_at, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      record.id,
      record.corridorId,
      record.routeId,
      record.cargoType,
      record.departureAt,
      record.notes,
      record.createdBy,
      record.createdAt
    );
  }

  return NextResponse.json(
    { shipment: record, storageMode: isSqliteEnabled() ? 'sqlite' : 'localStorage' },
    { status: 201 }
  );
}
