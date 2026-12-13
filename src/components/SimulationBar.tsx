'use client';

import React from 'react';
import { History, Pause, Play, RotateCcw, X } from 'lucide-react';
import { formatIsoToWib } from '@/lib/format';

interface SimulationBarProps {
  active: boolean;
  playing: boolean;
  progress: number; // 0..100
  currentTimeMs: number | null;
  minTimeMs: number;
  maxTimeMs: number;
  visibleCount: number;
  onTogglePlay: () => void;
  onChangeProgress: (val: number) => void;
  onReset: () => void;
  onClose: () => void;
}

export function SimulationBar({
  active,
  playing,
  progress,
  currentTimeMs,
  minTimeMs,
  maxTimeMs,
  visibleCount,
  onTogglePlay,
  onChangeProgress,
  onReset,
  onClose,
}: SimulationBarProps) {
  if (!active) return null;

  return (
    <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 px-3.5 py-2.5 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-950">
            <History className="h-3 w-3" />
            Simulasi: data lampau
          </span>
          <span className="text-xs font-bold text-slate-900">
            Putar ulang gempa dan gerakan tanah historis ({visibleCount} kejadian tampil)
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-600 hover:bg-amber-200/60 cursor-pointer"
          aria-label="Tutup simulasi"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onTogglePlay}
          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{playing ? 'Jeda' : 'Putar'}</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-amber-100 cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          Ulang
        </button>

        <input
          type="range"
          min={0}
          max={100}
          value={progress}
          onChange={(e) => onChangeProgress(Number(e.target.value))}
          className="flex-1 min-w-[140px] accent-amber-600 cursor-pointer"
          aria-label="Garis waktu simulasi data lampau"
        />

        <span className="text-[11px] font-bold text-slate-800">
          {currentTimeMs ? formatIsoToWib(new Date(currentTimeMs).toISOString()) : 'tidak tersedia'}
        </span>
      </div>

      <div className="mt-1 flex justify-between text-[10px] text-slate-600">
        <span>Awal: {formatIsoToWib(new Date(minTimeMs).toISOString())}</span>
        <span>Catatan: Simulasi data lampau MAGMA, bukan prediksi kejadian mendatang.</span>
        <span>Akhir: {formatIsoToWib(new Date(maxTimeMs).toISOString())}</span>
      </div>
    </div>
  );
}

