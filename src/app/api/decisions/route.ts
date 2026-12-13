import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getActiveSession } from '@/lib/auth';
import { buildEvaluatedCorridors } from '@/lib/corridors';
import { getDb, isSqliteEnabled } from '@/lib/db';
import { getMagmaSnapshot } from '@/lib/magma-client';
import { LABEL_TEXT } from '@/lib/rules';
import type { DecisionAction, DecisionLogRecord } from '@/lib/types';

const VALID_ACTIONS: DecisionAction[] = ['berangkat', 'ganti_rute', 'tunda'];

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: NextRequest) {
  if (!isSqliteEnabled()) {
    if (request.nextUrl.searchParams.get('format') === 'csv') {
      const header = [
        'ID Keputusan',
        'ID Shipment',
        'Koridor',
        'Rute',
        'Label Rute (Internal)',
        'Tindakan',
        'Alasan',
        'Ringkasan Paparan',
        'Dispatcher',
        'Waktu Keputusan',
      ]
        .map(csvCell)
        .join(',');
      return new NextResponse('\uFEFF' + header, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="kawaljalur-log-keputusan.csv"',
        },
      });
    }
    return NextResponse.json({ storageMode: 'localStorage', logs: [] });
  }

  const db = getDb();
  const rows = db
    .prepare(
      'SELECT id, shipment_id, corridor_id, route_id, action, reason, route_label, summary_text, decided_by, decided_at FROM decision_logs ORDER BY decided_at DESC'
    )
    .all() as Array<{
    id: string;
    shipment_id: string;
    corridor_id: string;
    route_id: string;
    action: DecisionAction;
    reason: string;
    route_label: DecisionLogRecord['routeLabel'];
    summary_text: string;
    decided_by: string;
    decided_at: string;
  }>;

  const logs: DecisionLogRecord[] = rows.map((r) => ({
    id: r.id,
    shipmentId: r.shipment_id,
    corridorId: r.corridor_id,
    routeId: r.route_id,
    action: r.action,
    reason: r.reason,
    routeLabel: r.route_label,
    summaryText: r.summary_text,
    decidedBy: r.decided_by,
    decidedAt: r.decided_at,
  }));

  if (request.nextUrl.searchParams.get('format') === 'csv') {
    const header = [
      'ID Keputusan',
      'ID Shipment',
      'Koridor',
      'Rute',
      'Label Rute (Internal)',
      'Tindakan',
      'Alasan',
      'Ringkasan Paparan',
      'Dispatcher',
      'Waktu Keputusan',
    ]
      .map(csvCell)
      .join(',');

    const lines = logs.map((l) =>
      [
        l.id,
        l.shipmentId,
        l.corridorId,
        l.routeId,
        LABEL_TEXT[l.routeLabel] || l.routeLabel,
        l.action,
        l.reason,
        l.summaryText,
        l.decidedBy,
        l.decidedAt,
      ]
        .map(csvCell)
        .join(',')
    );

    const csvContent = '\uFEFF' + [header, ...lines].join('\r\n');
    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="kawaljalur-log-keputusan.csv"',
      },
    });
  }

  return NextResponse.json({ storageMode: 'sqlite', logs });
}

export async function POST(request: NextRequest) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json(
      { error: 'Silakan login sebagai dispatcher terlebih dahulu untuk menyimpan keputusan.' },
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
  const shipmentId = typeof b.shipmentId === 'string' ? b.shipmentId.trim() : '';
  const routeId = typeof b.routeId === 'string' ? b.routeId.trim() : '';
  const corridorId = typeof b.corridorId === 'string' ? b.corridorId.trim() : '';
  const action = typeof b.action === 'string' ? (b.action.trim() as DecisionAction) : ('' as DecisionAction);
  const reason = typeof b.reason === 'string' ? b.reason.trim() : '';

  if (!VALID_ACTIONS.includes(action)) {
    return NextResponse.json({ error: 'Tindakan harus berangkat, ganti_rute, atau tunda.' }, { status: 400 });
  }

  if (reason.length < 3 || reason.length > 1000) {
    return NextResponse.json({ error: 'Alasan keputusan harus 3–1000 karakter.' }, { status: 400 });
  }

  if (!/^SHP-[A-Z0-9-]+$/i.test(shipmentId)) {
    return NextResponse.json({ error: 'ID shipment tidak valid.' }, { status: 400 });
  }

  const snapshot = await getMagmaSnapshot();
  const { routes } = buildEvaluatedCorridors(snapshot);

  if (isSqliteEnabled()) {
    const db = getDb();
    const shipment = db
      .prepare('SELECT id, corridor_id, route_id, cargo_type, departure_at FROM shipments WHERE id = ?')
      .get(shipmentId) as
      | { id: string; corridor_id: string; route_id: string; cargo_type: string; departure_at: string }
      | undefined;

    if (!shipment) {
      return NextResponse.json({ error: 'Shipment tidak ditemukan.' }, { status: 404 });
    }

    const targetRoute = routes.find((r) => r.routeId === (routeId || shipment.route_id));
    if (!targetRoute || targetRoute.corridorId !== shipment.corridor_id) {
      return NextResponse.json({ error: 'Rute keputusan tidak cocok dengan koridor shipment.' }, { status: 400 });
    }

    const summaryText = targetRoute.topReasons.slice(0, 2).join(' | ');
    const record: DecisionLogRecord = {
      id: `DEC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      shipmentId: shipment.id,
      corridorId: shipment.corridor_id,
      routeId: targetRoute.routeId,
      action,
      reason,
      routeLabel: targetRoute.label,
      summaryText,
      decidedBy: session.username,
      decidedAt: new Date().toISOString(),
    };

    db.prepare(
      'INSERT INTO decision_logs (id, shipment_id, corridor_id, route_id, action, reason, route_label, summary_text, decided_by, decided_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      record.id,
      record.shipmentId,
      record.corridorId,
      record.routeId,
      record.action,
      record.reason,
      record.routeLabel,
      record.summaryText,
      record.decidedBy,
      record.decidedAt
    );

    return NextResponse.json({ log: record, storageMode: 'sqlite' }, { status: 201 });
  }

  // Serverless / Vercel mode: tanpa SQLite, kembalikan record tervalidasi untuk disimpan di localStorage
  const targetRoute = routes.find((r) => r.routeId === routeId);
  if (!targetRoute || (corridorId && targetRoute.corridorId !== corridorId)) {
    return NextResponse.json({ error: 'Rute keputusan tidak cocok dengan koridor.' }, { status: 400 });
  }

  const summaryText = targetRoute.topReasons.slice(0, 2).join(' | ');
  const record: DecisionLogRecord = {
    id: `DEC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    shipmentId,
    corridorId: targetRoute.corridorId,
    routeId: targetRoute.routeId,
    action,
    reason,
    routeLabel: targetRoute.label,
    summaryText,
    decidedBy: session.username,
    decidedAt: new Date().toISOString(),
  };

  return NextResponse.json({ log: record, storageMode: 'localStorage' }, { status: 201 });
}
