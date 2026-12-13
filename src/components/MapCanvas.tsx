'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import along from '@turf/along';
import { lineString } from '@turf/helpers';
import {
  AlertTriangle,
  Crosshair,
  Filter,
  Layers,
  Minus,
  Plus,
} from 'lucide-react';
import {
  RISK_META,
  VOLCANO_LEVEL_TEXT,
  formatIsoToWib,
  formatKmRange,
  formatRouteText,
} from '@/lib/format';
import type {
  EarthquakeItem,
  EvaluatedRoute,
  GroundMovementItem,
  RiskLabel,
  SegmentEvaluation,
  VolcanoListItem,
  VolcanoVarItem,
} from '@/lib/types';
import type { SelectedDetail } from './DetailPanel';

const WMS_ENDPOINT = 'https://vsi.esdm.go.id/data/api/public/geohazard/map-layer/wms';

interface WmsLayerOption {
  id: string;
  label: string;
  layerName: string | null;
  note: string;
}

const WMS_OPTIONS: WmsLayerOption[] = [
  {
    id: 'off',
    label: 'Mati (Default)',
    layerName: null,
    note: 'Tidak ada overlay WMS aktif.',
  },
  {
    id: 'jabar_zonasi',
    label: 'Zonasi Bahaya Jawa Barat',
    layerName: 'stakeholder_pvmbg:Jabar_Zonasi',
    note: 'Layer resmi tercantum pada dokumentasi API MAGMA.',
  },
  {
    id: 'krb_gunung',
    label: 'KRB Gunung Api',
    layerName: process.env.NEXT_PUBLIC_WMS_LAYER_KRB_GUNUNG || null,
    note: process.env.NEXT_PUBLIC_WMS_LAYER_KRB_GUNUNG
      ? 'Dikonfigurasi via env.'
      : 'Nama layer belum tersedia di dokumentasi publik (GetCapabilities dinonaktifkan).',
  },
  {
    id: 'gerakan_tanah',
    label: 'Kerentanan Gerakan Tanah',
    layerName: process.env.NEXT_PUBLIC_WMS_LAYER_GERAKAN_TANAH || null,
    note: process.env.NEXT_PUBLIC_WMS_LAYER_GERAKAN_TANAH
      ? 'Dikonfigurasi via env.'
      : 'Nama layer belum tersedia di dokumentasi publik (GetCapabilities dinonaktifkan).',
  },
  {
    id: 'krb_gempa',
    label: 'KRB Gempa Bumi',
    layerName: process.env.NEXT_PUBLIC_WMS_LAYER_KRB_GEMPA || null,
    note: process.env.NEXT_PUBLIC_WMS_LAYER_KRB_GEMPA
      ? 'Dikonfigurasi via env.'
      : 'Nama layer belum tersedia di dokumentasi publik (GetCapabilities dinonaktifkan).',
  },
  {
    id: 'tsunami',
    label: 'KRB Tsunami',
    layerName: process.env.NEXT_PUBLIC_WMS_LAYER_TSUNAMI || null,
    note: process.env.NEXT_PUBLIC_WMS_LAYER_TSUNAMI
      ? 'Dikonfigurasi via env.'
      : 'Nama layer belum tersedia di dokumentasi publik (GetCapabilities dinonaktifkan).',
  },
];

interface MapCanvasProps {
  routes: EvaluatedRoute[];
  selectedRouteId: string;
  hoveredRouteId: string | null;
  selectedSegmentId: string | null;
  hoveredSegment: SegmentEvaluation | null;
  flyToRouteTrigger: { routeId: string; seq: number } | null;
  zoomSegmentTrigger: { segment: SegmentEvaluation; seq: number } | null;
  traceActive: boolean;
  traceKm: number;
  traceSegment: SegmentEvaluation | null;
  traceCameraFollow?: boolean;
  traceDisclaimer?: string;
  volcanoList: VolcanoListItem[];
  volcanoVar: VolcanoVarItem[];
  earthquakes: EarthquakeItem[];
  groundMovements: GroundMovementItem[];
  simulationActive: boolean;
  layoutKey: string;
  onSelectDetail: (detail: SelectedDetail) => void;
  onSelectRoute: (routeId: string) => void;
}

function createVolcanoSvgIcon(status: number): L.DivIcon {
  const color =
    status >= 4
      ? '#B91C1C'
      : status === 3
        ? '#DC2626'
        : status === 2
          ? '#EA580C'
          : '#0284C7';
  const html = `
    <div style="width:28px;height:28px;border-radius:9999px;background:#ffffff;border:2.5px solid ${color};display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,23,42,0.28);">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
        <path d="M4 19L10 7H14L20 19H4Z" fill="${color}"/>
        <path d="M9.5 6.5C10 4.5 14 4.5 14.5 6.5" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
      </svg>
    </div>`;
  return L.divIcon({
    html,
    className: 'kj-marker-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function createEarthquakeSvgIcon(): L.DivIcon {
  const html = `
    <div style="width:26px;height:26px;border-radius:9999px;background:#ffffff;border:2.5px solid #7C3AED;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,23,42,0.28);">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
        <path d="M3 12H7L9.5 5L14.5 19L17 12H21" stroke="#7C3AED" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>`;
  return L.divIcon({
    html,
    className: 'kj-marker-icon',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function createLandslideSvgIcon(): L.DivIcon {
  const html = `
    <div style="width:26px;height:26px;border-radius:9999px;background:#ffffff;border:2.5px solid #D97706;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,23,42,0.28);">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
        <path d="M4 18L11 7L15 13L20 18H4Z" fill="#D97706" fill-opacity="0.25" stroke="#D97706" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="17.5" cy="7.5" r="2" fill="#D97706"/>
      </svg>
    </div>`;
  return L.divIcon({
    html,
    className: 'kj-marker-icon',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function createSegmentHoverIcon(color: string): L.DivIcon {
  const html = `
    <div style="width:22px;height:22px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 0 0 3px rgba(15,23,42,0.75), 0 3px 8px rgba(15,23,42,0.35);"></div>
  `;
  return L.divIcon({
    html,
    className: 'kj-marker-icon',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

function createTruckIcon(color: string, km: number, labelText: string): L.DivIcon {
  const html = `
    <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
      <div style="white-space:nowrap;margin-bottom:4px;padding:2px 7px;border-radius:9999px;background:#0F172A;color:#ffffff;font-size:10px;font-weight:700;border:1.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);">
        KM ${km.toFixed(1)} · <span style="color:${color === '#DC2626' ? '#FCA5A5' : color === '#EA580C' ? '#FDBA74' : color === '#0284C7' ? '#7DD3FC' : '#CBD5E1'}">${labelText}</span>
      </div>
      <div style="width:32px;height:32px;border-radius:9999px;background:#0B3C8C;border:2.5px solid #ffffff;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(15,23,42,0.4);">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
          <path d="M1 3H15V16H1V3Z" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
          <path d="M15 8H19L22 11V16H15V8Z" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="5.5" cy="18.5" r="2" fill="#38BDF8" stroke="#ffffff" stroke-width="1.5"/>
          <circle cx="18.5" cy="18.5" r="2" fill="#38BDF8" stroke="#ffffff" stroke-width="1.5"/>
        </svg>
      </div>
    </div>
  `;
  return L.divIcon({
    html,
    className: 'kj-marker-icon',
    iconSize: [140, 56],
    iconAnchor: [70, 42],
  });
}

function latLngToMercator(lat: number, lng: number): [number, number] {
  const x = (lng * 20037508.34) / 180;
  let y = Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) / (Math.PI / 180);
  y = (y * 20037508.34) / 180;
  return [x, y];
}

export function MapCanvas({
  routes,
  selectedRouteId,
  hoveredRouteId,
  selectedSegmentId,
  hoveredSegment,
  flyToRouteTrigger,
  zoomSegmentTrigger,
  traceActive,
  traceKm,
  traceSegment,
  traceCameraFollow = false,
  traceDisclaimer,
  volcanoList,
  volcanoVar,
  earthquakes,
  groundMovements,
  simulationActive,
  layoutKey,
  onSelectDetail,
  onSelectRoute,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const hoverLayerRef = useRef<L.LayerGroup | null>(null);
  const truckLayerRef = useRef<L.LayerGroup | null>(null);
  const wmsLayerRef = useRef<L.TileLayer.WMS | null>(null);
  const activeTooltipRef = useRef<L.Tooltip | null>(null);
  const hasFittedAllRef = useRef(false);

  const [layerPanelOpen, setLayerPanelOpen] = useState(false);
  const [showVolcanoes, setShowVolcanoes] = useState(true);
  const [showEarthquakes, setShowEarthquakes] = useState(true);
  const [showGroundMovements, setShowGroundMovements] = useState(true);
  const [visibleLabels, setVisibleLabels] = useState<Record<RiskLabel, boolean>>({
    prioritas_eskalasi: true,
    perlu_ditinjau: true,
    data_belum_lengkap: true,
    tidak_terpapar: true,
  });

  const [activeWmsId, setActiveWmsId] = useState<string>('off');
  const [wmsLoadedAt, setWmsLoadedAt] = useState<string | null>(null);
  const [wmsError, setWmsError] = useState<string | null>(null);

  const activeWmsOption = useMemo(
    () => WMS_OPTIONS.find((o) => o.id === activeWmsId) || WMS_OPTIONS[0],
    [activeWmsId]
  );

  const varByCode = useMemo(() => {
    const map = new Map<string, VolcanoVarItem>();
    for (const v of volcanoVar) {
      if (v.gunung_api?.code) map.set(v.gunung_api.code, v);
    }
    return map;
  }, [volcanoVar]);

  const closeActiveTooltip = () => {
    const map = mapRef.current;
    if (!map) return;
    if (activeTooltipRef.current) {
      map.closeTooltip(activeTooltipRef.current);
      activeTooltipRef.current = null;
    }
    map.eachLayer((layer) => {
      if (typeof (layer as L.Layer & { closeTooltip?: () => void }).closeTooltip === 'function') {
        (layer as L.Layer & { closeTooltip: () => void }).closeTooltip();
      }
    });
  };

  // Initialize Leaflet Map once + single tooltip enforcement + ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [-7.0, 108.6],
      zoom: 7,
      zoomControl: false,
    });

    map.createPane('wmsPane').style.zIndex = '350';
    map.createPane('routeCasingPane').style.zIndex = '430';
    map.createPane('routePane').style.zIndex = '450';
    map.createPane('hazardPane').style.zIndex = '620';
    map.createPane('hoverPane').style.zIndex = '650';
    map.createPane('truckPane').style.zIndex = '680';

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    hoverLayerRef.current = L.layerGroup().addTo(map);
    truckLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const handleTooltipOpen = (e: L.TooltipEvent) => {
      if (activeTooltipRef.current && activeTooltipRef.current !== e.tooltip) {
        map.closeTooltip(activeTooltipRef.current);
      }
      activeTooltipRef.current = e.tooltip;
    };

    const handleTooltipClose = (e: L.TooltipEvent) => {
      if (activeTooltipRef.current === e.tooltip) {
        activeTooltipRef.current = null;
      }
    };

    const handleMoveOrZoom = () => {
      if (activeTooltipRef.current) {
        map.closeTooltip(activeTooltipRef.current);
        activeTooltipRef.current = null;
      }
    };

    map.on('tooltipopen', handleTooltipOpen);
    map.on('tooltipclose', handleTooltipClose);
    map.on('movestart', handleMoveOrZoom);
    map.on('zoomstart', handleMoveOrZoom);
    map.on('dragstart', handleMoveOrZoom);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      ro.observe(el);
    }

    const handleWinResize = () => map.invalidateSize({ animate: false });
    window.addEventListener('resize', handleWinResize);

    return () => {
      window.removeEventListener('resize', handleWinResize);
      if (ro) ro.disconnect();
      map.off('tooltipopen', handleTooltipOpen);
      map.off('tooltipclose', handleTooltipClose);
      map.off('movestart', handleMoveOrZoom);
      map.off('zoomstart', handleMoveOrZoom);
      map.off('dragstart', handleMoveOrZoom);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Re-call invalidateSize when surrounding layout changes (e.g. detail drawer opens/closes)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 60);
    return () => clearTimeout(t);
  }, [layoutKey]);

  const fitAllRoutes = () => {
    const map = mapRef.current;
    if (!map || routes.length === 0) return;
    const allCoords: [number, number][] = [];
    for (const r of routes) {
      for (const [lng, lat] of r.fullGeometry) {
        allCoords.push([lat, lng]);
      }
    }
    if (allCoords.length > 0) {
      map.fitBounds(L.latLngBounds(allCoords), { padding: [40, 40] });
    }
  };

  useEffect(() => {
    if (!hasFittedAllRef.current && routes.length > 0 && mapRef.current) {
      fitAllRoutes();
      hasFittedAllRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes.length]);

  // Fly to bounds when user clicks a route card in left sidebar or Compare modal
  useEffect(() => {
    if (!flyToRouteTrigger || !mapRef.current) return;
    const route = routes.find((r) => r.routeId === flyToRouteTrigger.routeId);
    if (!route || route.fullGeometry.length === 0) return;
    const coords = route.fullGeometry.map(([lng, lat]) => [lat, lng] as [number, number]);
    mapRef.current.flyToBounds(L.latLngBounds(coords), { padding: [60, 60], duration: 0.7 });
  }, [flyToRouteTrigger, routes]);

  // Zoom to segment when clicked from bottom bar or "Segmen berikutnya yang perlu ditinjau"
  useEffect(() => {
    if (!zoomSegmentTrigger || !mapRef.current) return;
    const { segment } = zoomSegmentTrigger;
    closeActiveTooltip();
    mapRef.current.flyTo([segment.sampleLat, segment.sampleLng], Math.max(mapRef.current.getZoom(), 12), {
      duration: 0.6,
    });
  }, [zoomSegmentTrigger]);

  // Render routes & 2-km colored segments
  useEffect(() => {
    const group = routeLayerRef.current;
    if (!group) return;
    closeActiveTooltip();
    group.clearLayers();

    const ordered = [...routes].sort((a, b) => {
      const aScore = a.routeId === hoveredRouteId ? 2 : a.routeId === selectedRouteId ? 1 : 0;
      const bScore = b.routeId === hoveredRouteId ? 2 : b.routeId === selectedRouteId ? 1 : 0;
      return aScore - bScore;
    });

    for (const route of ordered) {
      const isSelected = route.routeId === selectedRouteId;
      const isHovered = route.routeId === hoveredRouteId;
      const isLit = isSelected || isHovered;
      const casingCoords = route.fullGeometry.map(([lng, lat]) => [lat, lng] as [number, number]);

      if (casingCoords.length > 1) {
        L.polyline(casingCoords, {
          pane: 'routeCasingPane',
          color: '#ffffff',
          weight: isLit ? 12 : 7,
          opacity: isLit ? 0.95 : 0.4,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(group);
      }

      for (const seg of route.segments) {
        if (!visibleLabels[seg.label]) continue;
        const coords = seg.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
        if (coords.length < 2) continue;

        const meta = RISK_META[seg.label];
        const isSegSelected = seg.segmentId === selectedSegmentId;
        const isSegHovered = hoveredSegment?.segmentId === seg.segmentId;

        const poly = L.polyline(coords, {
          pane: 'routePane',
          color: meta.color,
          weight: isSegSelected || isSegHovered ? 11 : isLit ? 7 : 4,
          opacity: isLit ? 0.98 : 0.28,
          lineCap: 'round',
          lineJoin: 'round',
        });

        const rawReason = seg.reasons[0] || '';
        const shortReason = rawReason.length > 120 ? `${rawReason.slice(0, 117)}...` : rawReason;

        poly.bindTooltip(
          `<div style="font-size:11px;line-height:1.4;">
            <div style="font-weight:700;color:#0F172A;">${formatRouteText(route.shortLabel)} · ${formatKmRange(seg.kmStart, seg.kmEnd)}</div>
            <div style="color:${meta.color};font-weight:700;margin:2px 0;">${meta.label}</div>
            <div style="color:#334155;">${shortReason}</div>
          </div>`,
          { sticky: true }
        );

        poly.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          closeActiveTooltip();
          onSelectRoute(route.routeId);
          onSelectDetail({ kind: 'segment', segment: seg });
        });

        poly.addTo(group);
      }
    }
  }, [
    routes,
    selectedRouteId,
    hoveredRouteId,
    selectedSegmentId,
    hoveredSegment,
    visibleLabels,
    onSelectDetail,
    onSelectRoute,
  ]);

  // Render hover pin marker when hovering a segment bar in ExposureProfileBar
  useEffect(() => {
    const group = hoverLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!hoveredSegment) return;

    closeActiveTooltip();
    const meta = RISK_META[hoveredSegment.label];
    const marker = L.marker([hoveredSegment.sampleLat, hoveredSegment.sampleLng], {
      pane: 'hoverPane',
      icon: createSegmentHoverIcon(meta.color),
      interactive: false,
    });
    marker.bindTooltip(
      `<div style="font-size:11px;line-height:1.35;"><strong>${formatKmRange(hoveredSegment.kmStart, hoveredSegment.kmEnd)}</strong><br/><span style="color:${meta.color};font-weight:700;">${meta.label}</span></div>`,
      { direction: 'top', offset: [0, -10] }
    );
    marker.addTo(group);
    marker.openTooltip();
  }, [hoveredSegment]);

  // Render animated truck marker during "Telusuri rute" / "Simulasi Perjalanan"
  useEffect(() => {
    const group = truckLayerRef.current;
    const map = mapRef.current;
    if (!group) return;
    group.clearLayers();
    if (!traceActive) return;

    const route = routes.find((r) => r.routeId === selectedRouteId);
    if (!route || route.fullGeometry.length < 2) return;

    const pt = along(lineString(route.fullGeometry), Math.min(traceKm, route.distanceKm), {
      units: 'kilometers',
    });
    const [lng, lat] = pt.geometry.coordinates;
    const segLabel = traceSegment?.label || route.label;
    const meta = RISK_META[segLabel];

    const marker = L.marker([lat, lng], {
      pane: 'truckPane',
      icon: createTruckIcon(meta.color, traceKm, meta.label),
      interactive: false,
    });
    marker.addTo(group);

    if (traceCameraFollow && map) {
      const targetZoom = Math.max(map.getZoom(), 11);
      map.setView([lat, lng], targetZoom, { animate: false });
    }
  }, [traceActive, traceKm, traceSegment, traceCameraFollow, routes, selectedRouteId]);

  // Render hazard markers (volcanoes, earthquakes, ground movements)
  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    closeActiveTooltip();
    group.clearLayers();

    if (showVolcanoes) {
      for (const v of volcanoList) {
        if (typeof v.ga_lat_gapi !== 'number' || typeof v.ga_lon_gapi !== 'number') continue;
        const levelText = VOLCANO_LEVEL_TEXT[v.ga_status] || `Level ${v.ga_status}`;
        const marker = L.marker([v.ga_lat_gapi, v.ga_lon_gapi], {
          pane: 'hazardPane',
          icon: createVolcanoSvgIcon(v.ga_status),
        });

        marker.bindTooltip(
          `<div style="font-size:11px;"><strong>G. ${v.ga_nama_gapi}</strong> (${v.ga_code})<br/>${levelText}</div>`,
          { direction: 'top', offset: [0, -10] }
        );

        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          closeActiveTooltip();
          onSelectDetail({
            kind: 'volcano',
            volcano: v,
            varItem: varByCode.get(v.ga_code) || null,
          });
        });

        marker.addTo(group);
      }
    }

    if (showEarthquakes) {
      for (const eq of earthquakes) {
        if (typeof eq.latitude !== 'number' || typeof eq.longitude !== 'number') continue;
        const marker = L.marker([eq.latitude, eq.longitude], {
          pane: 'hazardPane',
          icon: createEarthquakeSvgIcon(),
        });

        marker.bindTooltip(
          `<div style="font-size:11px;"><strong>Gempa M ${eq.magnitude}</strong> · Kedalaman ${eq.kedalaman} km<br/>${eq.local_datetime} ${eq.time_zone}</div>`,
          { direction: 'top', offset: [0, -10] }
        );

        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          closeActiveTooltip();
          onSelectDetail({ kind: 'earthquake', earthquake: eq });
        });

        marker.addTo(group);
      }
    }

    if (showGroundMovements) {
      for (const gm of groundMovements) {
        if (typeof gm.latitude !== 'number' || typeof gm.longitude !== 'number') continue;
        const marker = L.marker([gm.latitude, gm.longitude], {
          pane: 'hazardPane',
          icon: createLandslideSvgIcon(),
        });

        marker.bindTooltip(
          `<div style="font-size:11px;"><strong>Gerakan Tanah</strong><br/>${gm.kabupaten_kota}, ${gm.provinsi}<br/>${gm.local_datetime} ${gm.time_zone}</div>`,
          { direction: 'top', offset: [0, -10] }
        );

        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          closeActiveTooltip();
          onSelectDetail({ kind: 'ground_movement', gm });
        });

        marker.addTo(group);
      }
    }
  }, [
    showVolcanoes,
    showEarthquakes,
    showGroundMovements,
    volcanoList,
    varByCode,
    earthquakes,
    groundMovements,
    onSelectDetail,
  ]);

  // Manage optional WMS Layer (only 1 active, transparent, below routes, default off)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (wmsLayerRef.current) {
      map.removeLayer(wmsLayerRef.current);
      wmsLayerRef.current = null;
    }

    setWmsError(null);
    if (!activeWmsOption.layerName) {
      setWmsLoadedAt(null);
      return;
    }

    const layer = L.tileLayer.wms(WMS_ENDPOINT, {
      pane: 'wmsPane',
      layers: activeWmsOption.layerName,
      styles: '',
      format: 'image/png',
      transparent: true,
      version: '1.1.1',
      // @ts-expect-error tiled is passed through to GeoServer GWC per MAGMA docs
      tiled: true,
      opacity: 0.62,
      updateWhenIdle: true,
      keepBuffer: 0,
    });

    let hadError = false;
    layer.on('tileerror', () => {
      if (!hadError) {
        hadError = true;
        setWmsError(
          'Sebagian ubin layer WMS gagal dimuat dari server MAGMA. Peta, jalur, dan label segmen tetap berfungsi.'
        );
      }
    });

    layer.on('load', () => {
      setWmsLoadedAt(new Date().toISOString());
    });

    layer.addTo(map);
    setWmsLoadedAt(new Date().toISOString());
    wmsLayerRef.current = layer;

    const handleMapClick = async (ev: L.LeafletMouseEvent) => {
      if (!activeWmsOption.layerName) return;
      const bounds = map.getBounds();
      const size = map.getSize();
      const [minX, minY] = latLngToMercator(bounds.getSouth(), bounds.getWest());
      const [maxX, maxY] = latLngToMercator(bounds.getNorth(), bounds.getEast());
      const pt = map.latLngToContainerPoint(ev.latlng);

      const params = new URLSearchParams({
        layers: activeWmsOption.layerName,
        bbox: `${minX},${minY},${maxX},${maxY}`,
        width: String(size.x),
        height: String(size.y),
        x: String(Math.round(pt.x)),
        y: String(Math.round(pt.y)),
        srs: 'EPSG:3857',
      });

      try {
        const res = await fetch(`/api/wms/feature-info?${params.toString()}`);
        const data = (await res.json()) as {
          fetchedAt?: string;
          raw?: unknown;
          text?: string;
          error?: string;
        };
        onSelectDetail({
          kind: 'wms_info',
          layer: activeWmsOption.layerName,
          lat: ev.latlng.lat,
          lng: ev.latlng.lng,
          fetchedAt: data.fetchedAt || new Date().toISOString(),
          raw: data.raw,
          text: data.text,
          error: !res.ok ? data.error || `HTTP ${res.status}` : data.error,
        });
      } catch {
        onSelectDetail({
          kind: 'wms_info',
          layer: activeWmsOption.layerName,
          lat: ev.latlng.lat,
          lng: ev.latlng.lng,
          fetchedAt: new Date().toISOString(),
          error: 'Gagal mengambil GetFeatureInfo WMS. Jalur dan label segmen tetap aktif.',
        });
      }
    };

    map.on('click', handleMapClick);
    return () => {
      map.off('click', handleMapClick);
      if (wmsLayerRef.current) {
        map.removeLayer(wmsLayerRef.current);
        wmsLayerRef.current = null;
      }
    };
  }, [activeWmsOption, onSelectDetail]);

  const legendUrl = activeWmsOption.layerName
    ? `${WMS_ENDPOINT}?service=WMS&request=GetLegendGraphic&version=1.1.1&format=image/png&layer=${encodeURIComponent(
        activeWmsOption.layerName
      )}`
    : null;

  return (
    <div
      className="relative h-full w-full"
      style={{ position: 'relative', zIndex: 0, isolation: 'isolate' }}
    >
      <div ref={containerRef} className="h-full w-full" />

      {simulationActive && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-full border border-amber-400 bg-amber-100 px-3.5 py-1 text-xs font-extrabold text-amber-950 shadow-md">
          Simulasi: data lampau (bukan prediksi kejadian baru)
        </div>
      )}

      {traceDisclaimer && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-full border border-sky-400 bg-white px-3.5 py-1 text-xs font-extrabold text-[#0B3C8C] shadow-md">
          {traceDisclaimer}
        </div>
      )}

      {/* Top-right Map Controls + Layer Panel */}
      <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLayerPanelOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-md hover:bg-slate-50 cursor-pointer"
          >
            <Layers className="h-4 w-4 text-[#1E88E5]" />
            <span>Layer dan Filter</span>
          </button>

          <button
            type="button"
            onClick={fitAllRoutes}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 shadow-md hover:bg-slate-50 cursor-pointer"
            title="Tampilkan semua jalur"
          >
            <Crosshair className="h-4 w-4 text-[#0B3C8C]" />
            <span className="hidden sm:inline">Semua Jalur</span>
          </button>

          <div className="flex overflow-hidden rounded-xl border border-slate-200 bg-white shadow-md">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              className="p-2 text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Perbesar peta"
            >
              <Plus className="h-4 w-4" />
            </button>
            <div className="w-px bg-slate-200" />
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              className="p-2 text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Perkecil peta"
            >
              <Minus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {layerPanelOpen && (
          <div className="w-72 sm:w-80 max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3.5 text-xs shadow-xl space-y-3 kj-scrollbar">
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 font-extrabold text-slate-900">
                <Filter className="h-3.5 w-3.5 text-[#1E88E5]" />
                <span>Filter Marker Kejadian</span>
              </div>
              <div className="space-y-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showVolcanoes}
                    onChange={(e) => setShowVolcanoes(e.target.checked)}
                    className="accent-[#1E88E5]"
                  />
                  <span>Gunung Api ({volcanoList.length})</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showEarthquakes}
                    onChange={(e) => setShowEarthquakes(e.target.checked)}
                    className="accent-[#1E88E5]"
                  />
                  <span>Gempa Bumi ({earthquakes.length})</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showGroundMovements}
                    onChange={(e) => setShowGroundMovements(e.target.checked)}
                    className="accent-[#1E88E5]"
                  />
                  <span>Gerakan Tanah ({groundMovements.length})</span>
                </label>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-2.5">
              <div className="mb-1.5 font-extrabold text-slate-900">Filter dan Legenda Jalur</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(RISK_META) as RiskLabel[]).map((lbl) => (
                  <label key={lbl} className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={visibleLabels[lbl]}
                      onChange={(e) =>
                        setVisibleLabels((prev) => ({ ...prev, [lbl]: e.target.checked }))
                      }
                      className="accent-[#1E88E5]"
                    />
                    <span className={`h-2 w-2 rounded-full ${RISK_META[lbl].dotClass}`} />
                    <span className="truncate">{RISK_META[lbl].short}</span>
                  </label>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1 text-[10px] text-slate-600">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#B91C1C]" />
                  <span>Gunung Level IV</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
                  <span>Gunung Level III</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#EA580C]" />
                  <span>Gunung Level II</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#0284C7]" />
                  <span>Gunung Level I</span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-2.5 space-y-2">
              <div className="font-extrabold text-slate-900">
                Layer Kerawanan WMS (Opsional, 1 Aktif)
              </div>
              <div className="space-y-1.5">
                {WMS_OPTIONS.map((opt) => {
                  const disabled = opt.id !== 'off' && !opt.layerName;
                  return (
                    <label
                      key={opt.id}
                      className={`block rounded-xl border p-2 ${
                        disabled
                          ? 'border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed'
                          : activeWmsId === opt.id
                            ? 'border-[#1E88E5] bg-sky-50 text-slate-900 cursor-pointer'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="wms-layer"
                          disabled={disabled}
                          checked={activeWmsId === opt.id}
                          onChange={() => setActiveWmsId(opt.id)}
                          className="accent-[#1E88E5]"
                        />
                        <span className="font-bold text-[11px]">{opt.label}</span>
                      </div>
                      <p className="mt-0.5 pl-5 text-[10px] leading-snug">{opt.note}</p>
                    </label>
                  );
                })}
              </div>

              {wmsError && (
                <div className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{wmsError}</span>
                </div>
              )}

              {activeWmsOption.layerName && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5 text-[10px] text-slate-600">
                  <div className="font-bold text-slate-800">Legenda WMS (GetLegendGraphic)</div>
                  {legendUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={legendUrl}
                      alt={`Legenda ${activeWmsOption.label}`}
                      className="max-h-40 rounded border border-slate-200 bg-white p-1"
                    />
                  )}
                  <div>
                    <strong>Sumber:</strong> MAGMA Indonesia, PVMBG
                  </div>
                  <div>
                    <strong>Dimuat:</strong> {formatIsoToWib(wmsLoadedAt)}
                  </div>
                  <div>
                    Klik area peta saat layer aktif untuk melihat <code>GetFeatureInfo</code>.
                    Label segmen tetap berasal dari titik sampel (bukan warna tile).
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
