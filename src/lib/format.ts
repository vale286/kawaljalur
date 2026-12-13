import type { DecisionAction, RiskLabel } from './types';

export const RISK_META: Record<
  RiskLabel,
  {
    label: string;
    short: string;
    color: string;
    bgClass: string;
    textClass: string;
    borderClass: string;
    dotClass: string;
  }
> = {
  prioritas_eskalasi: {
    label: 'Prioritas Eskalasi',
    short: 'Eskalasi',
    color: '#DC2626',
    bgClass: 'bg-red-50',
    textClass: 'text-red-700',
    borderClass: 'border-red-200',
    dotClass: 'bg-red-600',
  },
  perlu_ditinjau: {
    label: 'Perlu Ditinjau',
    short: 'Ditinjau',
    color: '#EA580C',
    bgClass: 'bg-orange-50',
    textClass: 'text-orange-700',
    borderClass: 'border-orange-200',
    dotClass: 'bg-orange-600',
  },
  data_belum_lengkap: {
    label: 'Data Belum Lengkap',
    short: 'Belum Lengkap',
    color: '#64748B',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-700',
    borderClass: 'border-slate-300',
    dotClass: 'bg-slate-500',
  },
  tidak_terpapar: {
    label: 'Tidak Terpapar',
    short: 'Tidak Terpapar',
    color: '#0284C7',
    bgClass: 'bg-sky-50',
    textClass: 'text-sky-700',
    borderClass: 'border-sky-200',
    dotClass: 'bg-sky-600',
  },
};

export const VOLCANO_LEVEL_TEXT: Record<number, string> = {
  1: 'Level I (Normal)',
  2: 'Level II (Waspada)',
  3: 'Level III (Siaga)',
  4: 'Level IV (Awas)',
};

export const ACTION_LABEL: Record<DecisionAction, string> = {
  berangkat: 'Berangkat',
  ganti_rute: 'Ganti Rute',
  tunda: 'Tunda',
};

export function formatIsoToWib(iso: string | null | undefined): string {
  if (!iso) return 'tidak tersedia';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d) + ' WIB'
  );
}

export function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return 'tidak tersedia';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} menit`;
  if (m === 0) return `${h} jam`;
  return `${h} jam ${m} mnt`;
}

export function formatRouteText(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/\s*[–—]\s*/g, '-')
    .replace(/Jakarta\s*-\s*Bandung/gi, 'Jakarta-Bandung')
    .replace(/Yogyakarta\s*-\s*Semarang/gi, 'Yogyakarta-Semarang');
}

export function formatKmRange(kmStart: number, kmEnd: number): string {
  return `KM ${kmStart.toFixed(1)}-${kmEnd.toFixed(1)}`;
}

