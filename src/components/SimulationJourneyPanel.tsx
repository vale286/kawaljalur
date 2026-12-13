'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  GitCompareArrows,
  Pause,
  Play,
  RotateCcw,
  Save,
  Truck,
} from 'lucide-react';
import {
  ACTION_LABEL,
  RISK_META,
  formatDurationMinutes,
  formatIsoToWib,
  formatKmRange,
  formatRouteText,
} from '@/lib/format';
import { saveLocalDecision, saveLocalShipment } from '@/lib/local-store';
import type {
  DecisionAction,
  DecisionLogRecord,
  EndpointMeta,
  EvaluatedRoute,
  SegmentEvaluation,
} from '@/lib/types';

export type SimCargoOption = 'Pangan' | 'Obat' | 'Bantuan';

interface SimulationJourneyPanelProps {
  storageMode: 'sqlite' | 'localStorage';
  routes: EvaluatedRoute[];
  selectedCorridorId: string;
  selectedRoute: EvaluatedRoute | null;
  cargo: SimCargoOption;
  step: 1 | 2 | 3 | 4;
  playing: boolean;
  km: number;
  speed: 1 | 2;
  currentSegment: SegmentEvaluation | null;
  pausedAlertSegment: SegmentEvaluation | null;
  metas: Record<'volcano_list' | 'volcano_var' | 'earthquake' | 'ground_movement', EndpointMeta> | null;
  username: string | null;
  onSelectCorridor: (corridorId: string) => void;
  onSelectRoute: (routeId: string) => void;
  onSelectCargo: (cargo: SimCargoOption) => void;
  onChangeStep: (step: 1 | 2 | 3 | 4) => void;
  onStart: () => void;
  onTogglePause: () => void;
  onContinueFromAlert: () => void;
  onReset: () => void;
  onChangeSpeed: (speed: 1 | 2) => void;
  onCompareOtherRoutes: () => void;
  onOpenLogin: () => void;
  onDataUpdated: () => Promise<void>;
}

const STEP_LABELS: Array<{ num: 1 | 2 | 3 | 4; title: string }> = [
  { num: 1, title: 'Rute' },
  { num: 2, title: 'Barang' },
  { num: 3, title: 'Jalan' },
  { num: 4, title: 'Keputusan' },
];

const CARGO_OPTIONS: SimCargoOption[] = ['Pangan', 'Obat', 'Bantuan'];

const CORRIDOR_BUTTONS = [
  { id: 'jakarta-bandung', name: 'Jakarta-Bandung' },
  { id: 'yogya-semarang', name: 'Yogyakarta-Semarang' },
  { id: 'padang-bukittinggi', name: 'Padang-Bukittinggi' },
];

export function SimulationJourneyPanel({
  storageMode,
  routes,
  selectedCorridorId,
  selectedRoute,
  cargo,
  step,
  playing,
  km,
  speed,
  currentSegment,
  pausedAlertSegment,
  metas,
  username,
  onSelectCorridor,
  onSelectRoute,
  onSelectCargo,
  onChangeStep,
  onStart,
  onTogglePause,
  onContinueFromAlert,
  onReset,
  onChangeSpeed,
  onCompareOtherRoutes,
  onOpenLogin,
  onDataUpdated,
}: SimulationJourneyPanelProps) {
  const [action, setAction] = useState<DecisionAction>('berangkat');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [savedLog, setSavedLog] = useState<DecisionLogRecord | null>(null);
  const [copied, setCopied] = useState(false);

  const corridorRoutes = routes.filter((r) => r.corridorId === selectedCorridorId);
  const totalKm = Math.max(selectedRoute?.distanceKm || 1, 1);
  const progressPct = Math.min(100, Math.round((km / totalKm) * 100));
  const segMeta = currentSegment ? RISK_META[currentSegment.label] : null;

  async function handleSaveDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRoute) return;
    setFeedback(null);

    if (!username) {
      setFeedback({
        type: 'err',
        text: 'Login dispatcher diperlukan saat menyimpan keputusan.',
      });
      onOpenLogin();
      return;
    }

    if (reason.trim().length < 3) {
      setFeedback({ type: 'err', text: 'Alasan keputusan minimal 3 karakter.' });
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString().slice(0, 16);
      const shpRes = await fetch('/api/shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          corridorId: selectedRoute.corridorId,
          routeId: selectedRoute.routeId,
          cargoType: cargo,
          departureAt: nowIso,
          notes: `Dibuat dari Simulasi Perjalanan (KM ${km.toFixed(1)}/${selectedRoute.distanceKm.toFixed(1)} km)`,
        }),
      });
      const shpData = (await shpRes.json()) as {
        shipment?: import('@/lib/types').ShipmentRecord;
        error?: string;
      };
      if (!shpRes.ok || !shpData.shipment) {
        setFeedback({ type: 'err', text: shpData.error || 'Gagal membuat shipment.' });
        return;
      }
      if (storageMode === 'localStorage') {
        saveLocalShipment(shpData.shipment);
      }

      const decRes = await fetch('/api/decisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shipmentId: shpData.shipment.id,
          corridorId: selectedRoute.corridorId,
          routeId: selectedRoute.routeId,
          action,
          reason: reason.trim(),
        }),
      });
      const decData = (await decRes.json()) as { log?: DecisionLogRecord; error?: string };
      if (!decRes.ok || !decData.log) {
        setFeedback({ type: 'err', text: decData.error || 'Gagal menyimpan keputusan.' });
        return;
      }
      if (storageMode === 'localStorage') {
        saveLocalDecision(decData.log);
      }

      setSavedLog(decData.log);
      setFeedback({
        type: 'ok',
        text:
          storageMode === 'localStorage'
            ? `Keputusan ${decData.log.id} tersimpan di perangkat ini.`
            : `Keputusan ${decData.log.id} tersimpan ke SQLite.`,
      });
      await onDataUpdated();
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyNote() {
    if (!selectedRoute) return;
    const labelText = RISK_META[selectedRoute.label]?.label || selectedRoute.label;
    const lines = [
      `*CATATAN DISPATCH KAWALJALUR*`,
      savedLog ? `ID Keputusan: ${savedLog.id}` : null,
      `Koridor dan Rute: ${formatRouteText(selectedRoute.corridorName)} - ${formatRouteText(selectedRoute.routeName)}`,
      `Jenis Barang: ${cargo}`,
      `Label Rute (Internal): *${labelText}*`,
      `Tindakan: *${ACTION_LABEL[action]}*`,
      `Alasan: ${reason.trim() || savedLog?.reason || 'tidak tersedia'}`,
      `Progres Simulasi: KM ${km.toFixed(1)}/${selectedRoute.distanceKm.toFixed(1)} km`,
      `Sumber: MAGMA Indonesia, PVMBG. Bukan kanal peringatan resmi PVMBG.`,
    ]
      .filter((x) => x !== null)
      .join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setFeedback({ type: 'err', text: 'Gagal menyalin catatan ke clipboard.' });
    }
  }

  // Separate published time vs fetched time for the "Berhenti Otomatis" card
  const alertPublishedTime = pausedAlertSegment
    ? pausedAlertSegment.nearbyIncidents[0]
      ? `${pausedAlertSegment.nearbyIncidents[0].eventTime} ${pausedAlertSegment.nearbyIncidents[0].timeZone}`
      : pausedAlertSegment.matchedVolcano?.sinceDate
        ? `${pausedAlertSegment.matchedVolcano.sinceDate} (${pausedAlertSegment.matchedVolcano.timezone || 'WIB'})`
        : 'tidak tersedia (poligon zona statis)'
    : 'tidak tersedia';

  const alertFetchedTime = pausedAlertSegment
    ? formatIsoToWib(pausedAlertSegment.zoneFetchedAt || metas?.volcano_list.fetchedAt)
    : 'tidak tersedia';

  const alertMagmaUrl =
    pausedAlertSegment?.nearbyIncidents[0]?.url || 'https://magma.esdm.go.id/';

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header + 4-step Indicator */}
      <div className="border-b border-slate-200 px-3.5 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <Truck className="h-4 w-4 text-[#0B3C8C]" />
            <h2 className="text-xs font-extrabold text-slate-900">Simulasi Perjalanan</h2>
          </div>
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-300">
            Simulasi, bukan posisi truk asli
          </span>
        </div>

        {/* Stepper (flex-wrap so "4. Keputusan" never truncates) */}
        <div className="flex flex-wrap gap-1" aria-label="Langkah simulasi perjalanan">
          {STEP_LABELS.map((st) => {
            const active = step === st.num;
            const done = step > st.num;
            return (
              <button
                key={st.num}
                type="button"
                onClick={() => onChangeStep(st.num)}
                className={`flex-1 min-w-[74px] flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold border transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-[#0B3C8C] bg-[#0B3C8C] text-white'
                    : done
                      ? 'border-sky-200 bg-sky-50 text-[#0B3C8C]'
                      : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                <span>{st.num}.</span>
                <span>{st.title}</span>
              </button>
            );
          })}
        </div>

        <div className="text-[10px] font-semibold text-[#0B3C8C]">
          Rute belum memperhitungkan penutupan jalan
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs kj-scrollbar">
        {/* STEP 1: Pilih Koridor dan Rute */}
        <section
          className={`rounded-xl border p-2.5 space-y-2 ${
            step === 1 ? 'border-[#1E88E5] bg-sky-50/40' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-slate-900">
              1. Pilih Koridor dan Rute
            </span>
            {step === 1 && (
              <button
                type="button"
                onClick={() => onChangeStep(2)}
                className="text-[11px] font-bold text-[#1E88E5] hover:underline cursor-pointer"
              >
                Lanjut ke Barang
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CORRIDOR_BUTTONS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onSelectCorridor(c.id);
                  onChangeStep(1);
                }}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                  selectedCorridorId === c.id
                    ? 'border-[#0B3C8C] bg-[#0B3C8C] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            {corridorRoutes.map((r) => {
              const isSel = r.routeId === selectedRoute?.routeId;
              const rm = RISK_META[r.label];
              return (
                <button
                  key={r.routeId}
                  type="button"
                  onClick={() => {
                    onSelectRoute(r.routeId);
                    onChangeStep(2);
                  }}
                  className={`w-full rounded-xl border p-2 text-left transition cursor-pointer ${
                    isSel
                      ? 'border-[#1E88E5] bg-white ring-2 ring-[#1E88E5]/20'
                      : 'border-slate-200 bg-slate-50 hover:bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-bold text-slate-900">
                      {formatRouteText(r.shortLabel)} ({r.isPrimary ? 'Utama' : 'Alternatif'})
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${rm.bgClass} ${rm.textClass} ${rm.borderClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${rm.dotClass}`} />
                      {rm.label}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    {r.distanceKm.toFixed(1)} km · Est. OSRM {formatDurationMinutes(r.osrmDurationMin)}{' '}
                    (tanpa lalu lintas)
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* STEP 2: Pilih Barang */}
        <section
          className={`rounded-xl border p-2.5 space-y-2 ${
            step === 2 ? 'border-[#1E88E5] bg-sky-50/40' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="text-[11px] font-extrabold text-slate-900">2. Pilih Barang</div>
          <div className="grid grid-cols-3 gap-1.5">
            {CARGO_OPTIONS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  onSelectCargo(item);
                  if (step < 3) onChangeStep(3);
                }}
                className={`rounded-xl border px-2 py-1.5 text-xs font-bold transition cursor-pointer ${
                  cargo === item
                    ? 'border-[#0B3C8C] bg-[#0B3C8C] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        {/* STEP 3: Mulai dan Progres Truk */}
        <section
          className={`rounded-xl border p-2.5 space-y-2.5 ${
            step === 3 ? 'border-[#1E88E5] bg-sky-50/40' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-slate-900">
              3. Jalankan Simulasi (~30 dtk)
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              {([1, 2] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onChangeSpeed(sp)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                    speed === sp ? 'bg-[#0B3C8C] text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!playing && km === 0 ? (
              <button
                type="button"
                onClick={onStart}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0B3C8C] to-[#1E88E5] px-3 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Mulai</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={pausedAlertSegment ? onContinueFromAlert : onTogglePause}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0B3C8C] px-3 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#1E88E5] cursor-pointer"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{playing ? 'Jeda' : 'Lanjutkan'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Ulang</span>
            </button>
          </div>

          {/* Live KM, Label, dan Progres */}
          <div className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
              <span className="font-extrabold text-slate-900">
                KM {km.toFixed(1)} / {totalKm.toFixed(1)} km ({progressPct}%)
              </span>
              {segMeta && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${segMeta.bgClass} ${segMeta.textClass} ${segMeta.borderClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${segMeta.dotClass}`} />
                  {segMeta.label}
                </span>
              )}
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0B3C8C] via-[#1E88E5] to-[#38BDF8] transition-all duration-100"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="text-[10px] font-medium text-slate-500">
              Simulasi, bukan posisi truk asli
            </div>
          </div>

          {/* Auto-stop alert card */}
          {pausedAlertSegment && (
            <div className="rounded-xl border-2 border-orange-400 bg-orange-50 p-2.5 space-y-2 text-[11px]">
              <div className="flex items-start gap-1.5 font-extrabold text-orange-900">
                <AlertTriangle className="h-4 w-4 shrink-0 text-orange-600 mt-0.5" />
                <span>
                  Berhenti Otomatis:{' '}
                  {formatKmRange(pausedAlertSegment.kmStart, pausedAlertSegment.kmEnd)} (
                  {RISK_META[pausedAlertSegment.label].label})
                </span>
              </div>

              <ul className="list-disc pl-4 space-y-0.5 text-slate-800">
                {pausedAlertSegment.reasons.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>

              <div className="text-[10px] text-slate-700 space-y-0.5 border-t border-orange-200 pt-1.5">
                <div>
                  <strong>Sumber:</strong> MAGMA Indonesia, PVMBG
                </div>
                <div>
                  <strong>Waktu terbit data:</strong> {alertPublishedTime}
                </div>
                <div>
                  <strong>Waktu pengambilan:</strong> {alertFetchedTime}
                </div>
              </div>

              <div className="rounded-lg border border-orange-200 bg-white p-2 space-y-1 text-[10px] text-slate-700">
                <div className="font-extrabold text-slate-900">Yang perlu dilakukan:</div>
                <ol className="list-decimal pl-4 space-y-0.5">
                  <li>
                    <a
                      href={alertMagmaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[#1E88E5] hover:underline"
                    >
                      <span>Cek status terbaru di MAGMA</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </li>
                  <li>Konfirmasi kondisi jalan di lapangan</li>
                  <li>Bandingkan rute alternatif sebelum berangkat</li>
                  <li>Catat keputusan pada langkah 4</li>
                </ol>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={onContinueFromAlert}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#0B3C8C] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1E88E5] cursor-pointer"
                >
                  <Play className="h-3 w-3" />
                  <span>Lanjutkan</span>
                </button>
                <button
                  type="button"
                  onClick={onCompareOtherRoutes}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  <GitCompareArrows className="h-3 w-3 text-[#1E88E5]" />
                  <span>Bandingkan rute lain</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeStep(4)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-orange-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-orange-900 hover:bg-orange-100 cursor-pointer"
                >
                  <span>Catat keputusan</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* STEP 4: Keputusan dan Salin Catatan */}
        <section
          className={`rounded-xl border p-2.5 space-y-2 ${
            step === 4 ? 'border-[#1E88E5] bg-sky-50/40' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-slate-900">
              4. Keputusan Dispatch
            </span>
            {step < 4 && (
              <button
                type="button"
                onClick={() => onChangeStep(4)}
                className="text-[11px] font-bold text-[#1E88E5] hover:underline cursor-pointer"
              >
                Buka Keputusan
              </button>
            )}
          </div>

          <form onSubmit={handleSaveDecision} className="space-y-2">
            <div className="grid grid-cols-3 gap-1.5">
              {(['berangkat', 'ganti_rute', 'tunda'] as DecisionAction[]).map((act) => (
                <button
                  key={act}
                  type="button"
                  onClick={() => {
                    setAction(act);
                    onChangeStep(4);
                  }}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                    action === act
                      ? 'border-[#0B3C8C] bg-[#0B3C8C] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {ACTION_LABEL[act]}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              onFocus={() => onChangeStep(4)}
              placeholder="Tulis alasan keputusan (mis. rute terpapar kerentanan gerakan tanah Tinggi)..."
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            />

            {feedback && (
              <div
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                  feedback.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#0B3C8C] to-[#1E88E5] px-3 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>
                  {saving ? 'Menyimpan...' : username ? 'Simpan Keputusan' : 'Simpan (Login)'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyNote}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Tersalin' : 'Salin catatan'}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
