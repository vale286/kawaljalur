'use client';

import React from 'react';
import { Clock, GitCompareArrows, Route as RouteIcon, X } from 'lucide-react';
import { RISK_META, formatDurationMinutes, formatRouteText } from '@/lib/format';
import type { EvaluatedRoute, RiskLabel } from '@/lib/types';
import { ModalPortal } from './ModalPortal';

interface CompareModalProps {
  open: boolean;
  corridorId: string;
  routes: EvaluatedRoute[];
  onChangeCorridor: (corridorId: string) => void;
  onSelectRoute: (routeId: string) => void;
  onClose: () => void;
}

const LABELS: RiskLabel[] = [
  'prioritas_eskalasi',
  'perlu_ditinjau',
  'data_belum_lengkap',
  'tidak_terpapar',
];

function formatSigned(val: number, unit: string, decimals = 1): string {
  const fixed = decimals === 0 ? Math.round(val).toString() : val.toFixed(decimals);
  if (val > 0) return `+${fixed} ${unit}`;
  if (val < 0) return `${fixed} ${unit}`;
  return `0${decimals === 0 ? '' : '.0'} ${unit}`;
}

export function CompareModal({
  open,
  corridorId,
  routes,
  onChangeCorridor,
  onSelectRoute,
  onClose,
}: CompareModalProps) {
  if (!open) return null;

  const corridorRoutes = routes.filter((r) => r.corridorId === corridorId);
  const primaryRoute = corridorRoutes.find((r) => r.isPrimary) || corridorRoutes[0];
  const altRoute = corridorRoutes.find((r) => !r.isPrimary) || corridorRoutes[1];

  return (
    <ModalPortal open={open} onClose={onClose}>
      <div className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between bg-gradient-to-r from-[#0B3C8C] via-[#1E88E5] to-[#38BDF8] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-5 w-5" />
            <div>
              <h2 className="text-sm font-extrabold">Perbandingan Rute Utama dan Alternatif</h2>
              <p className="text-[11px] text-sky-100">
                Jarak, estimasi OSRM (tanpa lalu lintas), dan rincian KM per label internal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-white/20 cursor-pointer"
            aria-label="Tutup perbandingan"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'jakarta-bandung', name: 'Jakarta-Bandung' },
              { id: 'yogya-semarang', name: 'Yogyakarta-Semarang' },
              { id: 'padang-bukittinggi', name: 'Padang-Bukittinggi' },
            ].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onChangeCorridor(c.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  corridorId === c.id
                    ? 'bg-[#0B3C8C] text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-semibold text-[#0B3C8C]">
            Rute belum memperhitungkan penutupan jalan
          </span>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 kj-scrollbar">
          {/* Selisih Alternatif terhadap Utama */}
          {primaryRoute && altRoute && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs">
              <div className="mb-2 font-extrabold text-[#0B3C8C]">
                Selisih Alternatif ({formatRouteText(altRoute.shortLabel)}) terhadap Utama (
                {formatRouteText(primaryRoute.shortLabel)})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div className="rounded-xl bg-white p-2 border border-sky-100">
                  <div className="text-[10px] text-slate-500">Selisih Jarak</div>
                  <div className="font-extrabold text-slate-900">
                    {formatSigned(altRoute.distanceKm - primaryRoute.distanceKm, 'km')}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-2 border border-sky-100">
                  <div className="text-[10px] text-slate-500">Selisih Waktu OSRM</div>
                  <div className="font-extrabold text-slate-900">
                    {formatSigned(altRoute.osrmDurationMin - primaryRoute.osrmDurationMin, 'mnt', 0)}
                  </div>
                </div>
                {LABELS.map((lbl) => {
                  const diff = (altRoute.kmByLabel[lbl] || 0) - (primaryRoute.kmByLabel[lbl] || 0);
                  const lm = RISK_META[lbl];
                  return (
                    <div key={lbl} className="rounded-xl bg-white p-2 border border-sky-100">
                      <div className="flex items-center gap-1 text-[10px] text-slate-600">
                        <span className={`h-1.5 w-1.5 rounded-full ${lm.dotClass}`} />
                        <span>{lm.label}</span>
                      </div>
                      <div className="font-extrabold text-slate-900">{formatSigned(diff, 'km')}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {corridorRoutes.map((route) => {
              const rm = RISK_META[route.label];
              return (
                <div
                  key={route.routeId}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 mb-1">
                          {route.isPrimary ? 'Rute Utama' : 'Rute Alternatif'}
                        </span>
                        <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-1.5">
                          <RouteIcon className="h-4 w-4 text-[#1E88E5]" />
                          {formatRouteText(route.shortLabel)}
                        </h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${rm.bgClass} ${rm.textClass} ${rm.borderClass}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${rm.dotClass}`} />
                        {rm.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 border border-slate-100">
                      <div>
                        <div className="text-[10px] font-medium text-slate-500">Jarak Total</div>
                        <div className="text-sm font-extrabold text-slate-900">
                          {route.distanceKm.toFixed(1)} km
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-medium text-slate-500">
                          Estimasi OSRM <span className="text-slate-400">(tanpa lalu lintas)</span>
                        </div>
                        <div className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {formatDurationMinutes(route.osrmDurationMin)}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-800">Jumlah KM per Label</div>
                      {LABELS.map((lbl) => {
                        const lm = RISK_META[lbl];
                        const km = route.kmByLabel[lbl] || 0;
                        const pct =
                          route.distanceKm > 0 ? Math.round((km / route.distanceKm) * 100) : 0;
                        return (
                          <div key={lbl} className="space-y-0.5">
                            <div className="flex justify-between text-[11px]">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                                <span className={`h-2 w-2 rounded-full ${lm.dotClass}`} />
                                {lm.label}
                              </span>
                              <span className="font-bold text-slate-900">
                                {km.toFixed(1)} km ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${pct}%`, backgroundColor: lm.color }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
                      <div className="font-bold text-slate-800 mb-1">Pemicu Utama</div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-600">
                        {route.topReasons.map((reason, idx) => (
                          <li key={idx}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectRoute(route.routeId);
                      onClose();
                    }}
                    className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#0B3C8C] to-[#1E88E5] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 transition cursor-pointer"
                  >
                    Fokuskan Rute di Peta
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-[10px] text-slate-500">
          Sumber data kebencanaan: MAGMA Indonesia, PVMBG · Geometri dan estimasi waktu tanpa lalu
          lintas: OSRM (OpenStreetMap). Rute belum memperhitungkan penutupan jalan.
        </div>
      </div>
    </ModalPortal>
  );
}
