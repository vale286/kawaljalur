'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { RISK_META, formatIsoToWib } from '@/lib/format';
import { readLocalDecisions, readLocalShipments } from '@/lib/local-store';
import { parseMagmaDateTimeMs } from '@/lib/rules';
import type {
  DecisionLogRecord,
  EarthquakeItem,
  EndpointMeta,
  EvaluatedRoute,
  GroundMovementItem,
  SegmentEvaluation,
  ShipmentRecord,
  VolcanoListItem,
  VolcanoVarItem,
} from '@/lib/types';
import { CompareModal } from './CompareModal';
import { CorridorSidebar } from './CorridorSidebar';
import { DetailPanel, type SelectedDetail } from './DetailPanel';
import { DispatchModal } from './DispatchModal';
import { ExposureProfileBar } from './ExposureProfileBar';
import { type AppHeaderTab, HeaderBar } from './HeaderBar';
import { LoginModal } from './LoginModal';
import { RulesModal } from './RulesModal';
import { SimulationBar } from './SimulationBar';
import { type SimCargoOption, SimulationJourneyPanel } from './SimulationJourneyPanel';

const MapCanvas = dynamic(() => import('./MapCanvas').then((m) => m.MapCanvas), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-100 text-xs font-semibold text-slate-500">
      Memuat peta interaktif...
    </div>
  ),
});

interface OverviewPayload {
  source: string;
  disclaimer: string;
  storageMode: 'sqlite' | 'localStorage';
  serverTime: string;
  zoneUpdatedAt: string | null;
  samplingStats: { total: number; completed: number };
  anyExpired: boolean;
  anyStale: boolean;
  metas: Record<'volcano_list' | 'volcano_var' | 'earthquake' | 'ground_movement', EndpointMeta>;
  session: { username: string } | null;
  routes: EvaluatedRoute[];
  volcanoList: VolcanoListItem[];
  volcanoVar: VolcanoVarItem[];
  earthquakes: EarthquakeItem[];
  groundMovements: GroundMovementItem[];
}

function getExposedRunKey(route: EvaluatedRoute, seg: SegmentEvaluation): string | null {
  if (seg.label !== 'perlu_ditinjau' && seg.label !== 'prioritas_eskalasi') {
    return null;
  }
  const idx = route.segments.findIndex((s) => s.segmentId === seg.segmentId);
  if (idx === -1) return null;
  let start = idx;
  while (start > 0) {
    const prev = route.segments[start - 1];
    if (prev.label === 'perlu_ditinjau' || prev.label === 'prioritas_eskalasi') {
      start -= 1;
    } else {
      break;
    }
  }
  return `${route.routeId}:${start}:${seg.label === 'prioritas_eskalasi' ? 'esc' : 'rev'}`;
}

export function KawalJalurApp() {
  const [activeTab, setActiveTab] = useState<AppHeaderTab>('pantauan');

  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [shipments, setShipments] = useState<ShipmentRecord[]>([]);
  const [logs, setLogs] = useState<DecisionLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedRouteId, setSelectedRouteId] = useState<string>('jkt-bdg-cipularang');
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [hoveredSegment, setHoveredSegment] = useState<SegmentEvaluation | null>(null);
  const [flyToRouteTrigger, setFlyToRouteTrigger] = useState<{
    routeId: string;
    seq: number;
  } | null>(null);
  const [zoomSegmentTrigger, setZoomSegmentTrigger] = useState<{
    segment: SegmentEvaluation;
    seq: number;
  } | null>(null);
  const [detail, setDetail] = useState<SelectedDetail | null>(null);

  const [compareOpen, setCompareOpen] = useState(false);
  const [compareCorridorId, setCompareCorridorId] = useState('jakarta-bandung');
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);

  // Mobile bottom sheet state
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false);
  const [mobileTab, setMobileTab] = useState<'koridor' | 'profil' | 'detail'>('koridor');

  // Historical replay ("Data Lampau")
  const [histActive, setHistActive] = useState(false);
  const [histPlaying, setHistPlaying] = useState(false);
  const [histProgress, setHistProgress] = useState(100);

  // "Telusuri rute" truck animation (used in Peta Pantauan tab)
  const [traceActive, setTraceActive] = useState(false);
  const [tracePlaying, setTracePlaying] = useState(false);
  const [traceKm, setTraceKm] = useState(0);

  // "Simulasi Perjalanan" tab state (4 guided steps)
  const [simStep, setSimStep] = useState<1 | 2 | 3 | 4>(1);
  const [simCorridorId, setSimCorridorId] = useState('jakarta-bandung');
  const [simCargo, setSimCargo] = useState<SimCargoOption>('Pangan');
  const [simPlaying, setSimPlaying] = useState(false);
  const [simKm, setSimKm] = useState(0);
  const [simSpeed, setSimSpeed] = useState<1 | 2>(1);
  const [simPausedAlertSegment, setSimPausedAlertSegment] = useState<SegmentEvaluation | null>(null);
  const lastAlertRunKeyRef = useRef<string | null>(null);

  const fetchAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [ovRes, shpRes, decRes] = await Promise.all([
        fetch('/api/overview', { cache: 'no-store' }),
        fetch('/api/shipments', { cache: 'no-store' }),
        fetch('/api/decisions', { cache: 'no-store' }),
      ]);

      if (!ovRes.ok) {
        let serverDetail = '';
        try {
          const errJson = (await ovRes.json()) as { error?: string };
          if (errJson?.error) serverDetail = `: ${errJson.error}`;
        } catch {
          // ignore non-json error body
        }
        throw new Error(`HTTP ${ovRes.status}${serverDetail}`);
      }
      const ovData = (await ovRes.json()) as OverviewPayload;
      setOverview(ovData);
      if (ovData.storageMode === 'localStorage') {
        setShipments(readLocalShipments());
        setLogs(readLocalDecisions());
      } else {
        if (shpRes.ok) {
          const sData = (await shpRes.json()) as { shipments: ShipmentRecord[] };
          setShipments(sData.shipments || []);
        }
        if (decRes.ok) {
          const dData = (await decRes.json()) as { logs: DecisionLogRecord[] };
          setLogs(dData.logs || []);
        }
      }
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAll(false);
  }, [fetchAll]);

  const selectedRoute = useMemo(() => {
    if (!overview?.routes?.length) return null;
    return (
      overview.routes.find((r) => r.routeId === selectedRouteId) || overview.routes[0] || null
    );
  }, [overview, selectedRouteId]);

  // "Telusuri rute" timer (Peta Pantauan tab)
  useEffect(() => {
    if (activeTab !== 'pantauan' || !traceActive || !tracePlaying || !selectedRoute) return;
    const totalKm = Math.max(selectedRoute.distanceKm, 1);
    const stepKm = Math.max(totalKm / 150, 0.7);
    const timer = setInterval(() => {
      setTraceKm((prev) => {
        const next = prev + stepKm;
        if (next >= totalKm) {
          setTracePlaying(false);
          return totalKm;
        }
        return next;
      });
    }, 100);
    return () => clearInterval(timer);
  }, [activeTab, traceActive, tracePlaying, selectedRoute]);

  // "Simulasi Perjalanan" timer (~30 seconds at 1x, ~15 seconds at 2x)
  useEffect(() => {
    if (activeTab !== 'simulasi' || !simPlaying || !selectedRoute) return;
    const totalKm = Math.max(selectedRoute.distanceKm, 1);
    const stepKm = (totalKm / 300) * simSpeed; // 300 ticks * 100ms = 30 seconds at 1x

    const timer = setInterval(() => {
      setSimKm((prev) => Math.min(totalKm, prev + stepKm));
    }, 100);

    return () => clearInterval(timer);
  }, [activeTab, simPlaying, simSpeed, selectedRoute]);

  // Auto-stop on entering Perlu Ditinjau / Prioritas Eskalasi (once per contiguous run)
  useEffect(() => {
    if (activeTab !== 'simulasi' || !simPlaying || !selectedRoute) return;
    const totalKm = Math.max(selectedRoute.distanceKm, 1);
    const seg =
      selectedRoute.segments.find((s) => simKm >= s.kmStart && simKm <= s.kmEnd) ||
      selectedRoute.segments[selectedRoute.segments.length - 1] ||
      null;

    if (seg) {
      const runKey = getExposedRunKey(selectedRoute, seg);
      if (runKey && runKey !== lastAlertRunKeyRef.current) {
        lastAlertRunKeyRef.current = runKey;
        setSimPlaying(false);
        setSimPausedAlertSegment(seg);
        setMobileSheetExpanded(true);
        return;
      }
    }

    if (simKm >= totalKm) {
      setSimPlaying(false);
      setSimStep(4);
      setMobileSheetExpanded(true);
    }
  }, [activeTab, simPlaying, simKm, selectedRoute]);

  const activeTraceKm = activeTab === 'simulasi' ? simKm : traceKm;
  const activeTraceRunning = activeTab === 'simulasi' ? true : traceActive;

  const activeTraceSegment = useMemo(() => {
    if (!activeTraceRunning || !selectedRoute) return null;
    return (
      selectedRoute.segments.find(
        (s) => activeTraceKm >= s.kmStart && activeTraceKm <= s.kmEnd
      ) ||
      selectedRoute.segments[selectedRoute.segments.length - 1] ||
      null
    );
  }, [activeTraceRunning, selectedRoute, activeTraceKm]);

  // Historical replay ("Data Lampau") bounds
  const histBounds = useMemo(() => {
    const times: number[] = [];
    for (const eq of overview?.earthquakes || []) {
      const t = parseMagmaDateTimeMs(null, eq.local_datetime || eq.date, eq.time_zone || 'WIB');
      if (t !== null) times.push(t);
    }
    for (const gm of overview?.groundMovements || []) {
      const t = parseMagmaDateTimeMs(gm.iso_datetime, gm.local_datetime, gm.time_zone || 'WIB');
      if (t !== null) times.push(t);
    }
    if (times.length === 0) {
      const now = Date.now();
      return { min: now - 30 * 86400_000, max: now };
    }
    return { min: Math.min(...times), max: Math.max(...times) };
  }, [overview]);

  const histCutoffMs = useMemo(() => {
    if (!histActive) return null;
    return histBounds.min + ((histBounds.max - histBounds.min) * histProgress) / 100;
  }, [histActive, histBounds, histProgress]);

  useEffect(() => {
    if (!histActive || !histPlaying) return;
    const timer = setInterval(() => {
      setHistProgress((prev) => {
        if (prev >= 100) {
          setHistPlaying(false);
          return 100;
        }
        return Math.min(100, prev + 2);
      });
    }, 350);
    return () => clearInterval(timer);
  }, [histActive, histPlaying]);

  const displayedEarthquakes = useMemo(() => {
    const list = overview?.earthquakes || [];
    if (!histActive || histCutoffMs === null) return list;
    return list.filter((eq) => {
      const t = parseMagmaDateTimeMs(null, eq.local_datetime || eq.date, eq.time_zone || 'WIB');
      return t !== null && t <= histCutoffMs;
    });
  }, [overview, histActive, histCutoffMs]);

  const displayedGroundMovements = useMemo(() => {
    const list = overview?.groundMovements || [];
    if (!histActive || histCutoffMs === null) return list;
    return list.filter((gm) => {
      const t = parseMagmaDateTimeMs(gm.iso_datetime, gm.local_datetime, gm.time_zone || 'WIB');
      return t !== null && t <= histCutoffMs;
    });
  }, [overview, histActive, histCutoffMs]);

  const handleSelectRouteAndFly = useCallback((rid: string) => {
    setSelectedRouteId(rid);
    setSelectedSegmentId(null);
    setHoveredSegment(null);
    setTraceActive(false);
    setTracePlaying(false);
    setTraceKm(0);
    setSimPlaying(false);
    setSimKm(0);
    setSimPausedAlertSegment(null);
    lastAlertRunKeyRef.current = null;
    setFlyToRouteTrigger((prev) => ({ routeId: rid, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleSelectSegment = useCallback((seg: SegmentEvaluation) => {
    setSelectedRouteId(seg.routeId);
    setSelectedSegmentId(seg.segmentId);
    setZoomSegmentTrigger((prev) => ({ segment: seg, seq: (prev?.seq ?? 0) + 1 }));
    setDetail({ kind: 'segment', segment: seg });
    setMobileTab('detail');
    setMobileSheetExpanded(true);
  }, []);

  const handleNextReviewSegment = useCallback(() => {
    if (!selectedRoute) return;
    const candidates = selectedRoute.segments.filter(
      (s) => s.label === 'perlu_ditinjau' || s.label === 'prioritas_eskalasi'
    );
    if (candidates.length === 0) return;

    const currentIdx = selectedSegmentId
      ? candidates.findIndex((s) => s.segmentId === selectedSegmentId)
      : -1;
    let nextSeg: SegmentEvaluation;
    if (currentIdx !== -1) {
      nextSeg = candidates[(currentIdx + 1) % candidates.length];
    } else if (selectedSegmentId) {
      const curSegObj = selectedRoute.segments.find((s) => s.segmentId === selectedSegmentId);
      const curOrder = curSegObj ? curSegObj.segmentIndex : -1;
      nextSeg = candidates.find((s) => s.segmentIndex > curOrder) || candidates[0];
    } else {
      nextSeg = candidates[0];
    }
    handleSelectSegment(nextSeg);
  }, [selectedRoute, selectedSegmentId, handleSelectSegment]);

  const handleSelectDetail = useCallback((next: SelectedDetail) => {
    setDetail(next);
    if (next.kind === 'segment') {
      setSelectedSegmentId(next.segment.segmentId);
    }
    setMobileTab('detail');
    setMobileSheetExpanded(true);
  }, []);

  const handleLogout = async () => {
    await fetch('/api/auth/session', { method: 'DELETE' });
    await fetchAll(false);
  };

  const apiErrors = useMemo(() => {
    if (!overview?.metas) return [];
    return Object.values(overview.metas)
      .filter((m) => m.error)
      .map((m) => `${m.endpoint}: ${m.error}`);
  }, [overview]);

  const latestFetchIso = useMemo(() => {
    if (!overview?.metas) return null;
    const dates = Object.values(overview.metas)
      .map((m) => m.fetchedAt)
      .filter((x): x is string => Boolean(x))
      .sort();
    return dates[dates.length - 1] || null;
  }, [overview]);

  const layoutKey = `${activeTab}-${Boolean(detail)}-${mobileSheetExpanded}-${mobileTab}-${histActive}`;

  return (
    <div className="flex h-dvh w-screen flex-col overflow-hidden bg-slate-100">
      <HeaderBar
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          setHoveredSegment(null);
          if (tab === 'simulasi') {
            setDetail(null);
            setTraceActive(false);
            setTracePlaying(false);
            setMobileSheetExpanded(true);
            if (selectedRoute) {
              setSimCorridorId(selectedRoute.corridorId);
            }
          } else {
            setSimPlaying(false);
          }
        }}
        username={overview?.session?.username ?? null}
        lastFetchedIso={latestFetchIso}
        anyStale={Boolean(overview?.anyStale)}
        anyExpired={Boolean(overview?.anyExpired)}
        isRefreshing={refreshing}
        historicalReplayActive={histActive}
        onRefresh={() => fetchAll(true)}
        onOpenCompare={() => {
          if (selectedRoute) setCompareCorridorId(selectedRoute.corridorId);
          setCompareOpen(true);
        }}
        onOpenDispatch={() => setDispatchOpen(true)}
        onOpenRules={() => setRulesOpen(true)}
        onToggleHistoricalReplay={() => {
          setHistActive((v) => !v);
          setHistPlaying(false);
          setHistProgress(0);
        }}
        onOpenLogin={() => setLoginOpen(true)}
        onLogout={handleLogout}
      />

      {/* Alert strip when live MAGMA API had an issue */}
      {(loadError || apiErrors.length > 0) && (
        <div className="z-20 flex items-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-1.5 text-[11px] font-medium text-amber-900">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span className="truncate">
            {loadError
              ? `Gagal memuat API lokal: ${loadError}`
              : `Bukan data terkini (diambil: ${formatIsoToWib(latestFetchIso)}): ${apiErrors[0]}`}
          </span>
        </div>
      )}

      {/* Main Full-Screen Map Workspace (isolated stacking context) */}
      <main
        className="relative flex-1 overflow-hidden"
        style={{ position: 'relative', zIndex: 0, isolation: 'isolate' }}
      >
        <MapCanvas
          routes={overview?.routes || []}
          selectedRouteId={selectedRouteId}
          hoveredRouteId={hoveredRouteId}
          selectedSegmentId={selectedSegmentId}
          hoveredSegment={hoveredSegment}
          flyToRouteTrigger={flyToRouteTrigger}
          zoomSegmentTrigger={zoomSegmentTrigger}
          traceActive={activeTraceRunning}
          traceKm={activeTraceKm}
          traceSegment={activeTraceSegment}
          traceCameraFollow={activeTab === 'simulasi' && simPlaying}
          traceDisclaimer={
            activeTab === 'simulasi' ? 'Simulasi, bukan posisi truk asli' : undefined
          }
          volcanoList={overview?.volcanoList || []}
          volcanoVar={overview?.volcanoVar || []}
          earthquakes={displayedEarthquakes}
          groundMovements={displayedGroundMovements}
          simulationActive={histActive}
          layoutKey={layoutKey}
          onSelectDetail={handleSelectDetail}
          onSelectRoute={(rid) => {
            setSelectedRouteId(rid);
            setSelectedSegmentId(null);
          }}
        />

        {loading && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-slate-900/15">
            <div className="rounded-2xl bg-white px-5 py-3 text-xs font-bold text-slate-800 shadow-lg">
              Memuat koridor dan menyinkronkan data MAGMA...
            </div>
          </div>
        )}

        {/* TAB 1: PETA PANTAUAN PANELS */}
        {activeTab === 'pantauan' && (
          <>
            {/* DESKTOP LEFT PANEL: Daftar Koridor dan Ringkasan */}
            <aside className="hidden md:flex absolute top-3 left-3 bottom-36 z-20 w-[355px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
              <div className="border-b border-slate-200 px-3.5 py-2.5 flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-extrabold text-slate-900">Koridor Logistik</h2>
                  <p className="text-[10px] text-slate-500">
                    Hover untuk sorot · Klik untuk fokus peta
                  </p>
                </div>
                {overview?.samplingStats && (
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-[#0B3C8C] border border-sky-200">
                    {overview.samplingStats.completed}/{overview.samplingStats.total} titik
                  </span>
                )}
              </div>
              <div className="flex-1 overflow-y-auto p-3 kj-scrollbar">
                <CorridorSidebar
                  routes={overview?.routes || []}
                  selectedRouteId={selectedRouteId}
                  hoveredRouteId={hoveredRouteId}
                  onSelectRoute={handleSelectRouteAndFly}
                  onHoverRoute={setHoveredRouteId}
                  onOpenCompareForCorridor={(cid) => {
                    setCompareCorridorId(cid);
                    setCompareOpen(true);
                  }}
                />
              </div>
            </aside>

            {/* DESKTOP BOTTOM PANEL: Profil Paparan per KM (+ Data Lampau bar if active) */}
            <div className="hidden md:block absolute left-3 right-3 bottom-3 z-20 space-y-2">
              <SimulationBar
                active={histActive}
                playing={histPlaying}
                progress={histProgress}
                currentTimeMs={histCutoffMs}
                minTimeMs={histBounds.min}
                maxTimeMs={histBounds.max}
                visibleCount={displayedEarthquakes.length + displayedGroundMovements.length}
                onTogglePlay={() => setHistPlaying((p) => !p)}
                onChangeProgress={(v) => {
                  setHistPlaying(false);
                  setHistProgress(v);
                }}
                onReset={() => {
                  setHistPlaying(false);
                  setHistProgress(0);
                }}
                onClose={() => {
                  setHistActive(false);
                  setHistPlaying(false);
                }}
              />

              <div className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-xl">
                <ExposureProfileBar
                  route={selectedRoute}
                  selectedSegmentId={selectedSegmentId}
                  hoveredSegmentId={hoveredSegment?.segmentId ?? null}
                  traceActive={traceActive}
                  tracePlaying={tracePlaying}
                  traceKm={traceKm}
                  traceSegment={activeTraceSegment}
                  onSelectSegment={handleSelectSegment}
                  onHoverSegment={setHoveredSegment}
                  onNextReviewSegment={handleNextReviewSegment}
                  onToggleTrace={() => {
                    setTraceKm(0);
                    setTraceActive(true);
                    setTracePlaying(true);
                  }}
                  onToggleTracePlay={() => setTracePlaying((p) => !p)}
                  onStopTrace={() => {
                    setTraceActive(false);
                    setTracePlaying(false);
                    setTraceKm(0);
                  }}
                />
              </div>
            </div>
          </>
        )}

        {/* TAB 2: SIMULASI PERJALANAN (Koridor dan Profil bawaan disembunyikan agar peta lega) */}
        {activeTab === 'simulasi' && (
          <aside className="hidden md:flex absolute top-3 left-3 bottom-3 z-20 w-[370px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <SimulationJourneyPanel
              storageMode={overview?.storageMode ?? 'sqlite'}
              routes={overview?.routes || []}
              selectedCorridorId={simCorridorId}
              selectedRoute={selectedRoute}
              cargo={simCargo}
              step={simStep}
              playing={simPlaying}
              km={simKm}
              speed={simSpeed}
              currentSegment={activeTraceSegment}
              pausedAlertSegment={simPausedAlertSegment}
              metas={overview?.metas ?? null}
              username={overview?.session?.username ?? null}
              onSelectCorridor={(cid) => {
                setSimCorridorId(cid);
                const first = overview?.routes.find((r) => r.corridorId === cid);
                if (first) handleSelectRouteAndFly(first.routeId);
              }}
              onSelectRoute={handleSelectRouteAndFly}
              onSelectCargo={setSimCargo}
              onChangeStep={setSimStep}
              onStart={() => {
                setSimStep(3);
                setSimKm(0);
                setSimPausedAlertSegment(null);
                lastAlertRunKeyRef.current = null;
                setSimPlaying(true);
              }}
              onTogglePause={() => setSimPlaying((p) => !p)}
              onContinueFromAlert={() => {
                setSimPausedAlertSegment(null);
                setSimPlaying(true);
              }}
              onReset={() => {
                setSimPlaying(false);
                setSimKm(0);
                setSimPausedAlertSegment(null);
                lastAlertRunKeyRef.current = null;
                setSimStep(3);
              }}
              onChangeSpeed={setSimSpeed}
              onCompareOtherRoutes={() => {
                setCompareCorridorId(simCorridorId);
                setCompareOpen(true);
              }}
              onOpenLogin={() => setLoginOpen(true)}
              onDataUpdated={() => fetchAll(false)}
            />
          </aside>
        )}

        {/* DESKTOP RIGHT PANEL: Detail Marker / Segmen / WMS */}
        {detail && overview?.metas && (
          <aside className="hidden md:flex absolute top-16 right-3 bottom-36 z-20 w-[360px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <DetailPanel
              detail={detail}
              metas={overview.metas}
              onClose={() => setDetail(null)}
            />
          </aside>
        )}

        {/* MOBILE BOTTOM SHEET */}
        <div
          className={`md:hidden absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-2xl border-t border-slate-200 bg-white shadow-2xl transition-all duration-200 ${
            mobileSheetExpanded ? 'h-[62dvh]' : activeTab === 'simulasi' ? 'h-[120px]' : 'h-[152px]'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
            {activeTab === 'pantauan' ? (
              <div className="flex items-center gap-1">
                {(
                  [
                    ['koridor', 'Koridor'],
                    ['profil', 'Profil KM'],
                    ['detail', 'Detail'],
                  ] as const
                ).map(([tabId, label]) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => {
                      setMobileTab(tabId);
                      setMobileSheetExpanded(true);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      mobileTab === tabId
                        ? 'bg-[#0B3C8C] text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-xs font-extrabold text-[#0B3C8C]">
                Simulasi Perjalanan (Langkah {simStep}/4)
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileSheetExpanded((v) => !v)}
              className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Ubah tinggi panel bawah"
            >
              {mobileSheetExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronUp className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 kj-scrollbar">
            {activeTab === 'simulasi' ? (
              <SimulationJourneyPanel
                storageMode={overview?.storageMode ?? 'sqlite'}
                routes={overview?.routes || []}
                selectedCorridorId={simCorridorId}
                selectedRoute={selectedRoute}
                cargo={simCargo}
                step={simStep}
                playing={simPlaying}
                km={simKm}
                speed={simSpeed}
                currentSegment={activeTraceSegment}
                pausedAlertSegment={simPausedAlertSegment}
                metas={overview?.metas ?? null}
                username={overview?.session?.username ?? null}
                onSelectCorridor={(cid) => {
                  setSimCorridorId(cid);
                  const first = overview?.routes.find((r) => r.corridorId === cid);
                  if (first) handleSelectRouteAndFly(first.routeId);
                }}
                onSelectRoute={handleSelectRouteAndFly}
                onSelectCargo={setSimCargo}
                onChangeStep={setSimStep}
                onStart={() => {
                  setSimStep(3);
                  setSimKm(0);
                  setSimPausedAlertSegment(null);
                  lastAlertRunKeyRef.current = null;
                  setSimPlaying(true);
                  setMobileSheetExpanded(false);
                }}
                onTogglePause={() => setSimPlaying((p) => !p)}
                onContinueFromAlert={() => {
                  setSimPausedAlertSegment(null);
                  setSimPlaying(true);
                  setMobileSheetExpanded(false);
                }}
                onReset={() => {
                  setSimPlaying(false);
                  setSimKm(0);
                  setSimPausedAlertSegment(null);
                  lastAlertRunKeyRef.current = null;
                  setSimStep(3);
                }}
                onChangeSpeed={setSimSpeed}
                onCompareOtherRoutes={() => {
                  setCompareCorridorId(simCorridorId);
                  setCompareOpen(true);
                }}
                onOpenLogin={() => setLoginOpen(true)}
                onDataUpdated={() => fetchAll(false)}
              />
            ) : (
              <>
                {mobileTab === 'koridor' && (
                  <CorridorSidebar
                    routes={overview?.routes || []}
                    selectedRouteId={selectedRouteId}
                    hoveredRouteId={hoveredRouteId}
                    onSelectRoute={(rid) => {
                      handleSelectRouteAndFly(rid);
                      setMobileSheetExpanded(false);
                    }}
                    onHoverRoute={setHoveredRouteId}
                    onOpenCompareForCorridor={(cid) => {
                      setCompareCorridorId(cid);
                      setCompareOpen(true);
                    }}
                  />
                )}

                {mobileTab === 'profil' && (
                  <div className="space-y-2.5">
                    <SimulationBar
                      active={histActive}
                      playing={histPlaying}
                      progress={histProgress}
                      currentTimeMs={histCutoffMs}
                      minTimeMs={histBounds.min}
                      maxTimeMs={histBounds.max}
                      visibleCount={displayedEarthquakes.length + displayedGroundMovements.length}
                      onTogglePlay={() => setHistPlaying((p) => !p)}
                      onChangeProgress={(v) => {
                        setHistPlaying(false);
                        setHistProgress(v);
                      }}
                      onReset={() => {
                        setHistPlaying(false);
                        setHistProgress(0);
                      }}
                      onClose={() => {
                        setHistActive(false);
                        setHistPlaying(false);
                      }}
                    />
                    <ExposureProfileBar
                      route={selectedRoute}
                      selectedSegmentId={selectedSegmentId}
                      hoveredSegmentId={hoveredSegment?.segmentId ?? null}
                      traceActive={traceActive}
                      tracePlaying={tracePlaying}
                      traceKm={traceKm}
                      traceSegment={activeTraceSegment}
                      onSelectSegment={handleSelectSegment}
                      onHoverSegment={setHoveredSegment}
                      onNextReviewSegment={handleNextReviewSegment}
                      onToggleTrace={() => {
                        setTraceKm(0);
                        setTraceActive(true);
                        setTracePlaying(true);
                        setMobileSheetExpanded(false);
                      }}
                      onToggleTracePlay={() => setTracePlaying((p) => !p)}
                      onStopTrace={() => {
                        setTraceActive(false);
                        setTracePlaying(false);
                        setTraceKm(0);
                      }}
                    />
                  </div>
                )}

                {mobileTab === 'detail' &&
                  (detail && overview?.metas ? (
                    <DetailPanel
                      detail={detail}
                      metas={overview.metas}
                      onClose={() => {
                        setDetail(null);
                        setMobileTab('profil');
                      }}
                    />
                  ) : (
                    <div className="p-4 text-center text-xs text-slate-500">
                      Ketuk segmen jalur atau marker di peta untuk melihat detail lengkap.
                    </div>
                  ))}
              </>
            )}
          </div>
        </div>
      </main>

      {/* Always-visible Legend + Road Closure Notice + Attribution Bar */}
      <footer className="z-20 shrink-0 border-t border-slate-200 bg-white px-3 py-1.5 text-[10px] text-slate-700">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {(
              [
                'prioritas_eskalasi',
                'perlu_ditinjau',
                'data_belum_lengkap',
                'tidak_terpapar',
              ] as const
            ).map((lbl) => (
              <span key={lbl} className="inline-flex items-center gap-1 font-semibold">
                <span
                  className="h-2.5 w-4 rounded-xs border border-white shadow-xs"
                  style={{ backgroundColor: RISK_META[lbl].color }}
                />
                <span>{RISK_META[lbl].label}</span>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-medium text-slate-600">
            <span className="font-semibold text-[#0B3C8C]">
              Rute belum memperhitungkan penutupan jalan
            </span>
            <span>Sumber: MAGMA Indonesia, PVMBG. Bukan kanal peringatan resmi PVMBG.</span>
          </div>
        </div>
      </footer>

      {/* Portaled Modals (z-index: 2000 on document.body) */}
      <CompareModal
        open={compareOpen}
        corridorId={compareCorridorId}
        routes={overview?.routes || []}
        onChangeCorridor={setCompareCorridorId}
        onSelectRoute={handleSelectRouteAndFly}
        onClose={() => setCompareOpen(false)}
      />

      <DispatchModal
        open={dispatchOpen}
        storageMode={overview?.storageMode ?? 'sqlite'}
        username={overview?.session?.username ?? null}
        routes={overview?.routes || []}
        selectedRouteId={selectedRouteId}
        shipments={shipments}
        logs={logs}
        onClose={() => setDispatchOpen(false)}
        onOpenLogin={() => setLoginOpen(true)}
        onDataUpdated={() => fetchAll(false)}
      />

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onSuccess={() => {
          fetchAll(false);
        }}
      />
    </div>
  );
}
