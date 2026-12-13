'use client';

import React from 'react';
import { Clock, Navigation, Route as RouteIcon } from 'lucide-react';
import { RISK_META, formatDurationMinutes, formatRouteText } from '@/lib/format';
import type { EvaluatedRoute, RiskLabel } from '@/lib/types';

interface CorridorSidebarProps {
  routes: EvaluatedRoute[];
  selectedRouteId: string;
  hoveredRouteId: string | null;
  onSelectRoute: (routeId: string) => void;
  onHoverRoute: (routeId: string | null) => void;
  onOpenCompareForCorridor: (corridorId: string) => void;
}

const ORDERED_LABELS: RiskLabel[] = [
  'prioritas_eskalasi',
  'perlu_ditinjau',
  'data_belum_lengkap',
  'tidak_terpapar',
];

const VOLCANO_LEGEND = [
  { level: 'Level IV (Awas)', color: '#B91C1C' },
  { level: 'Level III (Siaga)', color: '#DC2626' },
  { level: 'Level II (Waspada)', color: '#EA580C' },
  { level: 'Level I (Normal)', color: '#0284C7' },
];

export function CorridorSidebar({
  routes,
  selectedRouteId,
  hoveredRouteId,
  onSelectRoute,
  onHoverRoute,
  onOpenCompareForCorridor,
}: CorridorSidebarProps) {
  const corridors = Array.from(
    routes.reduce((map, r) => {
      if (!map.has(r.corridorId)) {
        map.set(r.corridorId, {
          id: r.corridorId,
          name: r.corridorName,
          routes: [] as EvaluatedRoute[],
        });
      }
      map.get(r.corridorId)!.routes.push(r);
      return map;
    }, new Map<string, { id: string; name: string; routes: EvaluatedRoute[] }>())
  ).map(([, v]) => v);

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[10px] font-semibold text-[#0B3C8C]">
        Rute belum memperhitungkan penutupan jalan
      </div>

      {corridors.map((corridor) => (
        <div
          key={corridor.id}
          className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Navigation className="h-3.5 w-3.5 text-[#1E88E5]" />
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                {formatRouteText(corridor.name)}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenCompareForCorridor(corridor.id)}
              className="text-[11px] font-semibold text-[#1E88E5] hover:underline cursor-pointer"
            >
              Bandingkan
            </button>
          </div>

          <div className="space-y-2">
            {corridor.routes.map((route) => {
              const selected = route.routeId === selectedRouteId;
              const hovered = route.routeId === hoveredRouteId;
              const meta = RISK_META[route.label];

              return (
                <button
                  key={route.routeId}
                  type="button"
                  onClick={() => onSelectRoute(route.routeId)}
                  onMouseEnter={() => onHoverRoute(route.routeId)}
                  onMouseLeave={() => onHoverRoute(null)}
                  className={`w-full rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    selected
                      ? 'border-[#1E88E5] bg-white shadow-sm ring-2 ring-[#1E88E5]/25'
                      : hovered
                        ? 'border-[#38BDF8] bg-sky-50/60 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <RouteIcon className="h-3.5 w-3.5 shrink-0 text-[#0B3C8C]" />
                        <span className="text-xs font-bold text-slate-900">
                          {formatRouteText(route.shortLabel)}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {route.isPrimary ? 'Utama' : 'Alternatif'}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2.5 text-[11px] text-slate-600">
                        <span>{route.distanceKm.toFixed(1)} km</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-slate-400" />
                          {formatDurationMinutes(route.osrmDurationMin)}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                  </div>

                  {/* Ringkasan KM per label - tanpa truncation */}
                  <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-slate-100 pt-2">
                    {ORDERED_LABELS.map((lbl) => {
                      const km = route.kmByLabel[lbl] || 0;
                      const lm = RISK_META[lbl];
                      return (
                        <div
                          key={lbl}
                          className="flex items-center justify-between gap-1 rounded-md bg-slate-50 px-1.5 py-1 text-[10px]"
                        >
                          <span className="inline-flex items-center gap-1 text-slate-600 leading-tight">
                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${lm.dotClass}`} />
                            <span>{lm.short}</span>
                          </span>
                          <span className="shrink-0 font-bold text-slate-800">{km.toFixed(1)} km</span>
                        </div>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {/* Legenda Warna Jalur dan Gunung Api */}
      <div className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-2.5">
        <div>
          <p className="mb-1.5 text-[11px] font-bold text-slate-800">
            Legenda Warna Jalur (Label Internal)
          </p>
          <div className="space-y-1 text-[11px]">
            {ORDERED_LABELS.map((lbl) => {
              const lm = RISK_META[lbl];
              return (
                <div key={lbl} className="flex items-center gap-2 text-slate-700">
                  <span
                    className="h-2.5 w-5 shrink-0 rounded-sm border border-white shadow-xs"
                    style={{ backgroundColor: lm.color }}
                  />
                  <span className="font-semibold">{lm.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-2">
          <p className="mb-1.5 text-[11px] font-bold text-slate-800">
            Legenda Status Gunung Api dan Kejadian
          </p>
          <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-700">
            {VOLCANO_LEGEND.map((v) => (
              <div key={v.level} className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-white shadow-xs"
                  style={{ backgroundColor: v.color }}
                />
                <span>{v.level}</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-violet-600" />
              <span>Gempa Bumi</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-600" />
              <span>Gerakan Tanah</span>
            </div>
          </div>
        </div>

        <p className="text-[10px] leading-relaxed text-slate-500">
          Nilai zona <code>null</code> dicatat sebagai &ldquo;tidak ada zona terdata di titik
          sampel&rdquo;, bukan &ldquo;aman&rdquo;.
        </p>
      </div>
    </div>
  );
}
