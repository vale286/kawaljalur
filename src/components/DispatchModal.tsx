'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  ClipboardList,
  Copy,
  Download,
  Lock,
  Plus,
  Send,
  X,
} from 'lucide-react';
import { ACTION_LABEL, RISK_META, formatIsoToWib, formatRouteText } from '@/lib/format';
import {
  downloadDecisionsCsv,
  saveLocalDecision,
  saveLocalShipment,
} from '@/lib/local-store';
import type {
  DecisionAction,
  DecisionLogRecord,
  EvaluatedRoute,
  ShipmentRecord,
} from '@/lib/types';
import { ModalPortal } from './ModalPortal';

interface DispatchModalProps {
  open: boolean;
  storageMode: 'sqlite' | 'localStorage';
  username: string | null;
  routes: EvaluatedRoute[];
  selectedRouteId: string;
  shipments: ShipmentRecord[];
  logs: DecisionLogRecord[];
  onClose: () => void;
  onOpenLogin: () => void;
  onDataUpdated: () => Promise<void>;
}

export function DispatchModal({
  open,
  storageMode,
  username,
  routes,
  selectedRouteId,
  shipments,
  logs,
  onClose,
  onOpenLogin,
  onDataUpdated,
}: DispatchModalProps) {
  const defaultRoute = routes.find((r) => r.routeId === selectedRouteId) || routes[0];

  const [corridorId, setCorridorId] = useState(defaultRoute?.corridorId || 'jakarta-bandung');
  const [routeId, setRouteId] = useState(defaultRoute?.routeId || 'jkt-bdg-cipularang');
  const [cargoType, setCargoType] = useState('Pangan dan Air Bersih');
  const [departureAt, setDepartureAt] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [notes, setNotes] = useState('');

  const [activeShipmentId, setActiveShipmentId] = useState(shipments[0]?.id || '');
  const [decisionRouteId, setDecisionRouteId] = useState(defaultRoute?.routeId || 'jkt-bdg-cipularang');
  const [action, setAction] = useState<DecisionAction>('berangkat');
  const [reason, setReason] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const corridorRoutes = useMemo(
    () => routes.filter((r) => r.corridorId === corridorId),
    [routes, corridorId]
  );

  const selectedShipment = useMemo(
    () => shipments.find((s) => s.id === activeShipmentId) || shipments[0] || null,
    [shipments, activeShipmentId]
  );

  const decisionRoutes = useMemo(() => {
    const cid = selectedShipment?.corridorId || corridorId;
    return routes.filter((r) => r.corridorId === cid);
  }, [routes, selectedShipment, corridorId]);

  if (!open) return null;

  function handleCorridorChange(nextCid: string) {
    setCorridorId(nextCid);
    const first = routes.find((r) => r.corridorId === nextCid);
    if (first) setRouteId(first.routeId);
  }

  async function handleCreateShipment(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch('/api/shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ corridorId, routeId, cargoType, departureAt, notes }),
      });
      const data = (await res.json()) as { shipment?: ShipmentRecord; error?: string };
      if (!res.ok || !data.shipment) {
        setFeedback({ type: 'err', text: data.error || 'Gagal membuat shipment.' });
      } else {
        if (storageMode === 'localStorage') {
          saveLocalShipment(data.shipment);
        }
        setActiveShipmentId(data.shipment.id);
        setDecisionRouteId(data.shipment.routeId);
        setNotes('');
        await onDataUpdated();
        setFeedback({
          type: 'ok',
          text:
            storageMode === 'localStorage'
              ? `Shipment ${data.shipment.id} tersimpan di perangkat ini.`
              : `Shipment ${data.shipment.id} berhasil disimpan.`,
        });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedShipment) {
      setFeedback({ type: 'err', text: 'Buat atau pilih shipment terlebih dahulu.' });
      return;
    }
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch('/api/decisions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shipmentId: selectedShipment.id,
          corridorId: selectedShipment.corridorId,
          routeId: decisionRouteId,
          action,
          reason,
        }),
      });
      const data = (await res.json()) as { log?: DecisionLogRecord; error?: string };
      if (!res.ok || !data.log) {
        setFeedback({ type: 'err', text: data.error || 'Gagal menyimpan keputusan.' });
      } else {
        if (storageMode === 'localStorage') {
          saveLocalDecision(data.log);
        }
        setReason('');
        await onDataUpdated();
        setFeedback({
          type: 'ok',
          text:
            storageMode === 'localStorage'
              ? `Keputusan ${data.log.id} tersimpan di perangkat ini.`
              : `Keputusan ${data.log.id} tersimpan di SQLite.`,
        });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Gagal terhubung ke server.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyWhatsApp(log: DecisionLogRecord) {
    const shp = shipments.find((s) => s.id === log.shipmentId);
    const rt = routes.find((r) => r.routeId === log.routeId);
    const labelText = RISK_META[log.routeLabel]?.label || log.routeLabel;

    const lines = [
      `*CATATAN DISPATCH KAWALJALUR*`,
      `ID Keputusan: ${log.id}`,
      `Shipment: ${log.shipmentId}${shp ? ` (${shp.cargoType})` : ''}`,
      shp ? `Jadwal Berangkat: ${shp.departureAt}` : null,
      `Koridor dan Rute: ${rt ? `${formatRouteText(rt.corridorName)} - ${formatRouteText(rt.routeName)}` : log.routeId}`,
      `Label Internal Rute: *${labelText}*`,
      `Tindakan Dispatcher: *${ACTION_LABEL[log.action]}*`,
      `Alasan: ${log.reason}`,
      `Ringkasan Paparan: ${log.summaryText || 'tidak tersedia'}`,
      `Dispatcher: ${log.decidedBy} (${formatIsoToWib(log.decidedAt)})`,
      ``,
      `Sumber data bahaya: MAGMA Indonesia, PVMBG. Bukan kanal peringatan resmi PVMBG dan tidak memprediksi bencana.`,
    ]
      .filter((x) => x !== null)
      .join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      setCopiedId(log.id);
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      setFeedback({ type: 'err', text: 'Gagal menyalin ke clipboard browser.' });
    }
  }

  return (
    <ModalPortal open={open} onClose={onClose}>
      <div className="w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between bg-gradient-to-r from-[#0B3C8C] via-[#1E88E5] to-[#38BDF8] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5" />
            <div>
              <h2 className="text-sm font-extrabold">Shipment dan Log Keputusan Dispatcher</h2>
              <p className="text-[11px] text-sky-100">
                Catat shipment, pilih tindakan (berangkat / ganti rute / tunda), salin untuk
                WhatsApp dan unduh CSV
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-white/20 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 md:p-5 space-y-5 kj-scrollbar">
          {!username && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Anda dalam mode lihat saja. Login sebagai dispatcher untuk menambah shipment dan
                  menyimpan keputusan.
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenLogin}
                className="rounded-xl bg-[#0B3C8C] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1E88E5] transition cursor-pointer"
              >
                Masuk Dispatcher
              </button>
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Forms Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Form Tambah Shipment */}
            <form
              onSubmit={handleCreateShipment}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
            >
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <Plus className="h-3.5 w-3.5 text-[#1E88E5]" />
                1. Tambah Shipment
              </h3>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Koridor</label>
                  <select
                    value={corridorId}
                    onChange={(e) => handleCorridorChange(e.target.value)}
                    disabled={!username || busy}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="jakarta-bandung">Jakarta-Bandung</option>
                    <option value="yogya-semarang">Yogyakarta-Semarang</option>
                    <option value="padang-bukittinggi">Padang-Bukittinggi</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Rute Rencana
                  </label>
                  <select
                    value={routeId}
                    onChange={(e) => setRouteId(e.target.value)}
                    disabled={!username || busy}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    {corridorRoutes.map((r) => (
                      <option key={r.routeId} value={r.routeId}>
                        {formatRouteText(r.shortLabel)} ({RISK_META[r.label].short})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Jenis Barang Penting
                </label>
                <input
                  type="text"
                  required
                  value={cargoType}
                  onChange={(e) => setCargoType(e.target.value)}
                  disabled={!username || busy}
                  placeholder="Contoh: Pangan, Obat-obatan, Tenda BPBD"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Jadwal Berangkat
                </label>
                <input
                  type="datetime-local"
                  required
                  value={departureAt}
                  onChange={(e) => setDepartureAt(e.target.value)}
                  disabled={!username || busy}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={!username || busy}
                  placeholder="Armada / PIC posko tujuan"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={!username || busy}
                className="w-full rounded-xl bg-gradient-to-r from-[#0B3C8C] to-[#1E88E5] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                Simpan Shipment
              </button>
            </form>

            {/* Form Keputusan */}
            <form
              onSubmit={handleSaveDecision}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
            >
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                <Send className="h-3.5 w-3.5 text-[#1E88E5]" />
                2. Simpan Keputusan Dispatch
              </h3>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Pilih Shipment
                </label>
                <select
                  value={selectedShipment?.id || ''}
                  onChange={(e) => {
                    const shp = shipments.find((s) => s.id === e.target.value);
                    setActiveShipmentId(e.target.value);
                    if (shp) setDecisionRouteId(shp.routeId);
                  }}
                  disabled={!username || busy || shipments.length === 0}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {shipments.length === 0 ? (
                    <option value="">Belum ada shipment: tambahkan di kiri</option>
                  ) : (
                    shipments.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} · {s.cargoType} ({s.corridorId})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Rute Dipilih
                </label>
                <select
                  value={decisionRouteId}
                  onChange={(e) => setDecisionRouteId(e.target.value)}
                  disabled={!username || busy}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  {decisionRoutes.map((r) => (
                    <option key={r.routeId} value={r.routeId}>
                      {formatRouteText(r.routeName)}: {RISK_META[r.label].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Tindakan</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['berangkat', 'ganti_rute', 'tunda'] as DecisionAction[]).map((act) => (
                    <button
                      key={act}
                      type="button"
                      disabled={!username || busy}
                      onClick={() => setAction(act)}
                      className={`rounded-xl border px-2 py-1.5 text-xs font-bold transition cursor-pointer ${
                        action === act
                          ? 'border-[#0B3C8C] bg-[#0B3C8C] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {ACTION_LABEL[act]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Alasan Keputusan
                </label>
                <textarea
                  required
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={!username || busy}
                  placeholder="Contoh: Dialihkan via Boyolali karena segmen Magelang melintasi KRB Merapi Level III."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={!username || busy || !selectedShipment}
                className="w-full rounded-xl bg-gradient-to-r from-[#0B3C8C] to-[#1E88E5] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                Simpan Keputusan ke Log
              </button>
            </form>
          </div>

          {/* Decision Logs */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  Log Keputusan Tersimpan ({logs.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  {storageMode === 'localStorage'
                    ? 'Data shipment dan log tersimpan di perangkat ini (localStorage browser).'
                    : 'Disimpan di SQLite server sehingga tetap tersedia setelah server restart.'}
                </p>
              </div>
              {storageMode === 'localStorage' ? (
                <button
                  type="button"
                  onClick={() => downloadDecisionsCsv(logs)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#1E88E5]" />
                  Unduh CSV
                </button>
              ) : (
                <a
                  href="/api/decisions?format=csv"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 transition"
                >
                  <Download className="h-3.5 w-3.5 text-[#1E88E5]" />
                  Unduh CSV
                </a>
              )}
            </div>

            {logs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                Belum ada keputusan dispatch tercatat.
              </div>
            ) : (
              <div className="space-y-2.5">
                {logs.map((log) => {
                  const rm = RISK_META[log.routeLabel];
                  const shp = shipments.find((s) => s.id === log.shipmentId);
                  return (
                    <div
                      key={log.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-900">{log.id}</span>
                          <span className="rounded-md bg-[#0B3C8C] px-2 py-0.5 text-[10px] font-bold text-white">
                            {ACTION_LABEL[log.action]}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${rm.bgClass} ${rm.textClass} ${rm.borderClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${rm.dotClass}`} />
                            {rm.label}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyWhatsApp(log)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                        >
                          {copiedId === log.id ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Tersalin
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Salin untuk WhatsApp
                            </>
                          )}
                        </button>
                      </div>

                      <div className="mt-1.5 text-[11px] text-slate-600">
                        Shipment: <strong>{log.shipmentId}</strong>
                        {shp ? ` (${shp.cargoType} · Berangkat ${shp.departureAt})` : ''} · Rute:{' '}
                        <strong>{log.routeId}</strong>
                      </div>
                      <div className="mt-1 text-slate-800">
                        <strong>Alasan:</strong> {log.reason}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-500">
                        Dispatcher: {log.decidedBy} · {formatIsoToWib(log.decidedAt)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

