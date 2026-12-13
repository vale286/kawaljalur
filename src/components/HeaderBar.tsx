'use client';

import React from 'react';
import {
  AlertTriangle,
  BookOpen,
  ClipboardList,
  GitCompareArrows,
  History,
  LogIn,
  LogOut,
  Map as MapIcon,
  RefreshCw,
  Truck,
} from 'lucide-react';
import { formatIsoToWib } from '@/lib/format';

export type AppHeaderTab = 'pantauan' | 'simulasi';

interface HeaderBarProps {
  activeTab: AppHeaderTab;
  onChangeTab: (tab: AppHeaderTab) => void;
  username: string | null;
  lastFetchedIso: string | null;
  anyStale: boolean;
  anyExpired: boolean;
  isRefreshing: boolean;
  historicalReplayActive: boolean;
  onRefresh: () => void;
  onOpenCompare: () => void;
  onOpenDispatch: () => void;
  onOpenRules: () => void;
  onToggleHistoricalReplay: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
}

export function HeaderBar({
  activeTab,
  onChangeTab,
  username,
  lastFetchedIso,
  anyStale,
  anyExpired,
  isRefreshing,
  historicalReplayActive,
  onRefresh,
  onOpenCompare,
  onOpenDispatch,
  onOpenRules,
  onToggleHistoricalReplay,
  onOpenLogin,
  onLogout,
}: HeaderBarProps) {
  return (
    <header className="relative z-30 bg-gradient-to-r from-[#0B3C8C] via-[#1E88E5] to-[#38BDF8] text-white shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 md:px-5 md:py-2.5">
        {/* Brand Identity + Enlarged Logo */}
        <div className="flex items-center gap-3 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/Logo_KawalJalur.png"
            alt="Logo KawalJalur"
            className="h-11 sm:h-12 md:h-14 w-auto shrink-0 rounded-xl bg-white px-1.5 py-0.5 object-contain shadow-sm ring-1 ring-white/50"
          />
          <div className="min-w-0">
            <h1 className="text-base md:text-lg font-extrabold tracking-tight leading-tight">
              KawalJalur
            </h1>
            <p className="truncate text-[11px] text-sky-100/95">
              Dukungan Keputusan Logistik dan BPBD
            </p>
          </div>

          {/* Primary Tabs */}
          <nav
            className="ml-1 flex items-center rounded-xl bg-slate-950/25 p-1 ring-1 ring-white/25"
            aria-label="Mode tampilan utama"
          >
            <button
              type="button"
              onClick={() => onChangeTab('pantauan')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                activeTab === 'pantauan'
                  ? 'bg-white text-[#0B3C8C] shadow-xs'
                  : 'text-white/90 hover:bg-white/15'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              <span>Peta Pantauan</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('simulasi')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                activeTab === 'simulasi'
                  ? 'bg-white text-[#0B3C8C] shadow-xs'
                  : 'text-white/90 hover:bg-white/15'
              }`}
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Simulasi Perjalanan</span>
            </button>
          </nav>
        </div>

        {/* Status & Controls */}
        <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
          <div
            className={`hidden xl:flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium ring-1 ${
              anyStale || anyExpired
                ? 'bg-amber-500/25 text-amber-50 ring-amber-200/40'
                : 'bg-white/15 text-sky-50 ring-white/25'
            }`}
            title="Waktu pengambilan data MAGMA terakhir"
          >
            {(anyStale || anyExpired) && (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-200" />
            )}
            <span>
              {anyStale || anyExpired ? 'Bukan data terkini · ' : 'Sinkron: '}
              {formatIsoToWib(lastFetchedIso)}
            </span>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white ring-1 ring-white/25 hover:bg-white/25 active:scale-[0.98] disabled:opacity-60 transition cursor-pointer"
            title="Periksa ulang data MAGMA sesuai TTL cache"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Segarkan</span>
          </button>

          <button
            type="button"
            onClick={onOpenCompare}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white ring-1 ring-white/25 hover:bg-white/25 transition cursor-pointer"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            <span>Bandingkan</span>
          </button>

          <button
            type="button"
            onClick={onOpenDispatch}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#0B3C8C] shadow-sm hover:bg-sky-50 transition cursor-pointer"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Shipment dan Log</span>
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white ring-1 ring-white/25 hover:bg-white/25 transition cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Aturan</span>
          </button>

          <button
            type="button"
            onClick={onToggleHistoricalReplay}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold ring-1 transition cursor-pointer ${
              historicalReplayActive
                ? 'bg-amber-400 text-slate-950 ring-amber-200'
                : 'bg-white/15 text-white ring-white/25 hover:bg-white/25'
            }`}
            title="Putar ulang kejadian gempa dan gerakan tanah lampau"
          >
            <History className="h-3.5 w-3.5" />
            <span>Data Lampau</span>
          </button>

          {username ? (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/25 px-2.5 py-1 text-xs font-semibold text-emerald-50 ring-1 ring-emerald-200/40">
              <span className="max-w-[90px] truncate">{username}</span>
              <button
                type="button"
                onClick={onLogout}
                className="rounded p-0.5 hover:bg-white/20 cursor-pointer"
                title="Keluar"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900/30 px-2.5 py-1.5 text-xs font-semibold text-white ring-1 ring-white/30 hover:bg-slate-900/45 transition cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Masuk</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
