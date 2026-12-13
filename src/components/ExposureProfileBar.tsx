'use client';

import React from 'react';
import { FastForward, Pause, Play, Square, Truck } from 'lucide-react';
import {
  RISK_META,
  formatDurationMinutes,
  formatKmRange,
  formatRouteText,
} from '@/lib/format';
import type { EvaluatedRoute, SegmentEvaluation } from '@/lib/types';

interface ExposureProfileBarProps {
  route: EvaluatedRoute | null;
  selectedSegmentId: string | null;
  hoveredSegmentId: string | null;
  traceActive: boolean;
  tracePlaying: boolean;
  traceKm: number;
  traceSegment: SegmentEvaluation | null;
  onSelectSegment: (segment: SegmentEvaluation) => void;
  onHoverSegment: (segment: SegmentEvaluation | null) => void;
  onNextReviewSegment: () => void;
  onToggleTrace: () => void;
  onToggleTracePlay: () => void;
  onStopTrace: () => void;
}

export function ExposureProfileBar({
  route,
  selectedSegmentId,
  hoveredSegmentId,
  traceActive,
  tracePlaying,
  traceKm,
  traceSegment,
  onSelectSegment,
  onHoverSegment,
  onNextReviewSegment,
  onToggleTrace,
  onToggleTracePlay,
  onStopTrace,
}: ExposureProfileBarProps) {
  if (!route) {
    return (
      <div className="text-xs text-slate-500">Pilih koridor untuk melihat profil paparan per KM.</div>
    );
  }

  const routeMeta = RISK_META[route.label];
  const totalKm = Math.max(route.distanceKm, 1);
  const reviewableCount = route.segments.filter(
    (s) => s.label === 'perlu_ditinjau' || s.label === 'prioritas_eskalasi'
  ).length;
  const traceMeta = traceSegment ? RISK_META[traceSegment.label] : null;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-xs font-extrabold text-slate-900">
            Profil Paparan per KM: {formatRouteText(route.corridorName)} ({formatRouteText(route.shortLabel)})
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${routeMeta.bgClass} ${routeMeta.textClass} ${routeMeta.borderClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${routeMeta.dotClass}`} />
            {routeMeta.label}
          </span>
          <span className="hidden lg:inline text-[11px] text-slate-600">
            Total {route.distanceKm.toFixed(1)} km · {route.segments.length} segmen (±2 km) · Est. OSRM{' '}
            {formatDurationMinutes(route.osrmDurationMin)}{' '}
            <span className="text-slate-400">(tanpa lalu lintas)</span>
          </span>
        </div>

        {/* Action buttons: Next review segment & Trace route truck animation */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onNextReviewSegment}
            disabled={reviewableCount === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-orange-300 bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-800 hover:bg-orange-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
            title={
              reviewableCount > 0
                ? `Lompat ke segmen berikutnya yang perlu ditinjau (${reviewableCount} segmen)`
                : 'Tidak ada segmen yang perlu ditinjau atau dieskalasi pada rute ini'
            }
          >
            <FastForward className="h-3.5 w-3.5" />
            <span>Segmen berikutnya yang perlu ditinjau</span>
          </button>

          {!traceActive ? (
            <button
              type="button"
              onClick={onToggleTrace}
              className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#0B3C8C] to-[#1E88E5] px-2.5 py-1 text-[11px] font-bold text-white shadow-xs hover:opacity-95 cursor-pointer transition"
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Telusuri rute</span>
            </button>
          ) : (
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px]">
              <Truck className="h-3.5 w-3.5 text-[#0B3C8C]" />
              <span className="font-extrabold text-slate-900">
                KM {traceKm.toFixed(1)}
              </span>
              {traceMeta && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${traceMeta.bgClass} ${traceMeta.textClass} ${traceMeta.borderClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${traceMeta.dotClass}`} />
                  {traceMeta.label}
                </span>
              )}
              <span className="text-[10px] font-medium text-slate-600">
                (Animasi, bukan posisi asli)
              </span>
              <button
                type="button"
                onClick={onToggleTracePlay}
                className="inline-flex items-center gap-0.5 rounded-lg bg-[#0B3C8C] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#1E88E5] cursor-pointer"
                aria-label={tracePlaying ? 'Jeda penelusuran rute' : 'Lanjutkan penelusuran rute'}
              >
                {tracePlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span>{tracePlaying ? 'Jeda' : 'Lanjut'}</span>
              </button>
              <button
                type="button"
                onClick={onStopTrace}
                className="inline-flex items-center gap-0.5 rounded-lg border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                title="Hentikan animasi penelusuran rute"
              >
                <Square className="h-2.5 w-2.5" />
                <span>Tutup</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bar Segmen Interaktif */}
      <div
        className="flex h-7 w-full items-stretch gap-[1px] overflow-hidden rounded-xl border border-slate-200 bg-slate-200 p-0.5"
        role="list"
        aria-label="Profil segmen rute per kilometer"
      >
        {route.segments.map((seg) => {
          const widthPct = ((seg.kmEnd - seg.kmStart) / totalKm) * 100;
          const meta = RISK_META[seg.label];
          const isSelected = seg.segmentId === selectedSegmentId;
          const isHovered = seg.segmentId === hoveredSegmentId;

          return (
            <button
              key={seg.segmentId}
              type="button"
              onClick={() => onSelectSegment(seg)}
              onMouseEnter={() => onHoverSegment(seg)}
              onMouseLeave={() => onHoverSegment(null)}
              style={{
                width: `${Math.max(widthPct, 0.5)}%`,
                backgroundColor: meta.color,
              }}
              title={`${formatKmRange(seg.kmStart, seg.kmEnd)} · ${meta.label}\n${seg.reasons[0] || ''}`}
              className={`relative h-full transition-transform cursor-pointer focus:outline-none ${
                isSelected
                  ? 'z-10 scale-y-115 ring-2 ring-slate-950 rounded-[2px]'
                  : isHovered
                    ? 'z-10 scale-y-110 ring-2 ring-white rounded-[2px]'
                    : 'hover:opacity-85'
              }`}
              aria-label={`Segmen KM ${seg.kmStart} sampai ${seg.kmEnd}: ${meta.label}`}
            />
          );
        })}
      </div>

      {/* Skala KM */}
      <div className="flex items-center justify-between text-[10px] font-medium text-slate-500">
        <span>KM 0 ({route.originName})</span>
        <span>KM {Math.round(totalKm * 0.25)}</span>
        <span>KM {Math.round(totalKm * 0.5)}</span>
        <span>KM {Math.round(totalKm * 0.75)}</span>
        <span>
          KM {route.distanceKm.toFixed(1)} ({route.destinationName})
        </span>
      </div>
    </div>
  );
}
