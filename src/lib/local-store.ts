import { RISK_META } from './format';
import type { DecisionLogRecord, ShipmentRecord } from './types';

const SHIPMENTS_KEY = 'kawaljalur_shipments_v1';
const DECISIONS_KEY = 'kawaljalur_decisions_v1';

export function readLocalShipments(): ShipmentRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SHIPMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ShipmentRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalShipment(record: ShipmentRecord): ShipmentRecord[] {
  const existing = readLocalShipments();
  const next = [record, ...existing.filter((x) => x.id !== record.id)];
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SHIPMENTS_KEY, JSON.stringify(next));
  }
  return next;
}

export function readLocalDecisions(): DecisionLogRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DECISIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DecisionLogRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalDecision(record: DecisionLogRecord): DecisionLogRecord[] {
  const existing = readLocalDecisions();
  const next = [record, ...existing.filter((x) => x.id !== record.id)];
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(DECISIONS_KEY, JSON.stringify(next));
  }
  return next;
}

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadDecisionsCsv(logs: DecisionLogRecord[]): void {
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
      RISK_META[l.routeLabel]?.label || l.routeLabel,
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
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'kawaljalur-log-keputusan.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
