import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import along from '@turf/along';
import length from '@turf/length';
import lineSliceAlong from '@turf/line-slice-along';
import { lineString } from '@turf/helpers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CORRIDOR_DIR = path.join(ROOT, 'data', 'corridors');
const CORRIDORS_GEOJSON_PATH = path.join(CORRIDOR_DIR, 'corridors.geojson');
const ROUTES_META_PATH = path.join(CORRIDOR_DIR, 'routes.json');
const ZONE_SAMPLES_PATH = path.join(CORRIDOR_DIR, 'zone-samples.json');

const BASE_URL = 'https://vsi.esdm.go.id/data';
const SEGMENT_KM = 2;
const DELAY_MS = 3200; // >= 3 detik antar permintaan my-location

const ROUTE_DEFINITIONS = [
  {
    corridorId: 'jakarta-bandung',
    corridorName: 'Jakarta – Bandung',
    routeId: 'jkt-bdg-cipularang',
    routeName: 'Via Cipularang (Utama)',
    shortLabel: 'Cipularang',
    isPrimary: true,
    originName: 'Jakarta',
    destinationName: 'Bandung',
    waypoints: '106.8456,-6.2088;107.4433,-6.5569;107.6191,-6.9175',
  },
  {
    corridorId: 'jakarta-bandung',
    corridorName: 'Jakarta – Bandung',
    routeId: 'jkt-bdg-puncak',
    routeName: 'Via Puncak – Cianjur (Alternatif)',
    shortLabel: 'Puncak–Cianjur',
    isPrimary: false,
    originName: 'Jakarta',
    destinationName: 'Bandung',
    waypoints: '106.8456,-6.2088;106.9958,-6.7023;107.1425,-6.8204;107.6191,-6.9175',
  },
  {
    corridorId: 'yogya-semarang',
    corridorName: 'Yogyakarta – Semarang',
    routeId: 'yog-smg-magelang',
    routeName: 'Via Magelang (Utama)',
    shortLabel: 'Magelang',
    isPrimary: true,
    originName: 'Yogyakarta',
    destinationName: 'Semarang',
    waypoints: '110.3695,-7.7956;110.2178,-7.4706;110.4080,-7.2580;110.4167,-6.9667',
  },
  {
    corridorId: 'yogya-semarang',
    corridorName: 'Yogyakarta-Semarang',
    routeId: 'yog-smg-boyolali',
    routeName: 'Via Boyolali (Alternatif)',
    shortLabel: 'Boyolali',
    isPrimary: false,
    originName: 'Yogyakarta',
    destinationName: 'Semarang',
    waypoints: '110.3695,-7.7956;110.6064,-7.7058;110.5957,-7.5331;110.5084,-7.3305;110.4167,-6.9667',
  },
  {
    corridorId: 'padang-bukittinggi',
    corridorName: 'Padang-Bukittinggi',
    routeId: 'pdg-bkt-lembahanai',
    routeName: 'Via Padang Panjang (Lembah Anai) (Utama)',
    shortLabel: 'Lembah Anai',
    isPrimary: true,
    originName: 'Padang',
    destinationName: 'Bukittinggi',
    waypoints: '100.3543,-0.9492;100.289,-0.541;100.349,-0.483;100.3992,-0.4648;100.3692,-0.3056',
  },
  {
    corridorId: 'padang-bukittinggi',
    corridorName: 'Padang-Bukittinggi',
    routeId: 'pdg-bkt-malalak',
    routeName: 'Via Malalak (Alternatif)',
    shortLabel: 'Malalak',
    isPrimary: false,
    originName: 'Padang',
    destinationName: 'Bukittinggi',
    waypoints: '100.3543,-0.9492;100.289,-0.541;100.2545,-0.4095;100.3692,-0.3056',
  },
];

function round6(n) {
  return Math.round(n * 1e6) / 1e6;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

async function fetchOsrmRoute(def) {
  const url = `https://router.project-osrm.org/route/v1/driving/${def.waypoints}?overview=full&geometries=geojson`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`OSRM gagal untuk ${def.routeId}: HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data.code !== 'Ok' || !data.routes?.length) {
    throw new Error(`OSRM tidak menemukan rute untuk ${def.routeId}: ${data.code}`);
  }
  const route = data.routes[0];
  return {
    geometry: route.geometry,
    osrmDistanceKm: round2(route.distance / 1000),
    osrmDurationMin: Math.round(route.duration / 60),
  };
}

function buildRouteSegments(def, osrmRoute) {
  const line = lineString(osrmRoute.geometry.coordinates);
  const totalKm = round2(length(line, { units: 'kilometers' }));
  const segments = [];

  let kmStart = 0;
  let index = 0;
  while (kmStart < totalKm - 0.05) {
    const kmEnd = round2(Math.min(kmStart + SEGMENT_KM, totalKm));
    const sampleKm = round2((kmStart + kmEnd) / 2);
    const sliced = lineSliceAlong(line, kmStart, kmEnd, { units: 'kilometers' });
    const pt = along(line, sampleKm, { units: 'kilometers' });
    const [sampleLng, sampleLat] = pt.geometry.coordinates.map(round6);

    segments.push({
      type: 'Feature',
      properties: {
        featureType: 'segment',
        corridorId: def.corridorId,
        corridorName: def.corridorName,
        routeId: def.routeId,
        routeName: def.routeName,
        isPrimary: def.isPrimary,
        segmentIndex: index,
        segmentId: `${def.routeId}-seg-${String(index).padStart(3, '0')}`,
        kmStart,
        kmEnd,
        sampleKm,
        sampleLat,
        sampleLng,
      },
      geometry: sliced.geometry,
    });

    kmStart = kmEnd;
    index += 1;
  }

  const routeFeature = {
    type: 'Feature',
    properties: {
      featureType: 'route',
      corridorId: def.corridorId,
      corridorName: def.corridorName,
      routeId: def.routeId,
      routeName: def.routeName,
      shortLabel: def.shortLabel,
      isPrimary: def.isPrimary,
      originName: def.originName,
      destinationName: def.destinationName,
      distanceKm: totalKm,
      osrmDistanceKm: osrmRoute.osrmDistanceKm,
      osrmDurationMin: osrmRoute.osrmDurationMin,
      segmentCount: segments.length,
    },
    geometry: osrmRoute.geometry,
  };

  return { routeFeature, segments };
}

async function ensureCorridorsGeometry() {
  fs.mkdirSync(CORRIDOR_DIR, { recursive: true });

  let existingFeatures = [];
  let existingMeta = [];
  const existingRouteIds = new Set();

  if (fs.existsSync(CORRIDORS_GEOJSON_PATH) && fs.existsSync(ROUTES_META_PATH)) {
    const existing = JSON.parse(fs.readFileSync(CORRIDORS_GEOJSON_PATH, 'utf8'));
    existingFeatures = existing.features || [];
    existingMeta = JSON.parse(fs.readFileSync(ROUTES_META_PATH, 'utf8'));
    for (const m of existingMeta) {
      if (m.routeId) existingRouteIds.add(m.routeId);
    }
  }

  const missingDefs = ROUTE_DEFINITIONS.filter((d) => !existingRouteIds.has(d.routeId));
  if (missingDefs.length === 0) {
    const segmentCount = existingFeatures.filter((f) => f.properties.featureType === 'segment').length;
    console.log(`[OSRM] Menggunakan GeoJSON tersimpan (${existingRouteIds.size} rute, ${segmentCount} segmen).`);
    return {
      type: 'FeatureCollection',
      metadata: {
        source: 'OSRM (OpenStreetMap)',
        segmentIntervalKm: SEGMENT_KM,
        generatedAt: new Date().toISOString(),
      },
      features: existingFeatures,
    };
  }

  console.log(`[OSRM] Mengambil geometri ${missingDefs.length} rute baru dari OSRM (OpenStreetMap)...`);
  const allFeatures = [...existingFeatures];
  const routesMeta = [...existingMeta];

  for (const def of missingDefs) {
    const osrmRoute = await fetchOsrmRoute(def);
    const { routeFeature, segments } = buildRouteSegments(def, osrmRoute);
    allFeatures.push(routeFeature, ...segments);
    routesMeta.push({
      ...routeFeature.properties,
      generatedAt: new Date().toISOString(),
    });
    console.log(
      `[OSRM] ${def.routeId}: ${routeFeature.properties.distanceKm} km, ${routeFeature.properties.osrmDurationMin} menit, ${segments.length} segmen.`
    );
    await delay(800);
  }

  const collection = {
    type: 'FeatureCollection',
    metadata: {
      source: 'OSRM (OpenStreetMap)',
      segmentIntervalKm: SEGMENT_KM,
      generatedAt: new Date().toISOString(),
    },
    features: allFeatures,
  };

  fs.writeFileSync(CORRIDORS_GEOJSON_PATH, JSON.stringify(collection, null, 2) + '\n', 'utf8');
  fs.writeFileSync(ROUTES_META_PATH, JSON.stringify(routesMeta, null, 2) + '\n', 'utf8');
  console.log(`[OSRM] GeoJSON diperbarui di data/corridors/corridors.geojson.`);
  return collection;
}

function loadZoneSamples() {
  if (!fs.existsSync(ZONE_SAMPLES_PATH)) {
    return {
      source: 'MAGMA Indonesia, PVMBG (/api/public/geohazard/my-location)',
      updatedAt: null,
      samples: {},
    };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(ZONE_SAMPLES_PATH, 'utf8'));
    return {
      source: parsed.source || 'MAGMA Indonesia, PVMBG (/api/public/geohazard/my-location)',
      updatedAt: parsed.updatedAt || null,
      samples: parsed.samples || {},
    };
  } catch {
    return {
      source: 'MAGMA Indonesia, PVMBG (/api/public/geohazard/my-location)',
      updatedAt: null,
      samples: {},
    };
  }
}

function saveZoneSamples(store) {
  store.updatedAt = new Date().toISOString();
  const tmpPath = `${ZONE_SAMPLES_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpPath, ZONE_SAMPLES_PATH);
}

async function queryZone(lat, lng) {
  const url = `${BASE_URL}/api/public/geohazard/my-location?lat=${lat}&lng=${lng}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }

  if (res.status === 429) {
    const retryAfterSec = Number(res.headers.get('retry-after')) || 5;
    return { rateLimited: true, retryAfterSec, status: 429, message: json?.message || 'Rate limited' };
  }

  if (!res.ok || !json?.success) {
    return {
      ok: false,
      status: res.status,
      error: json?.message || `HTTP ${res.status}`,
      data: null,
    };
  }

  return {
    ok: true,
    status: res.status,
    error: null,
    data: json.data,
  };
}

async function main() {
  const collection = await ensureCorridorsGeometry();
  const segments = collection.features.filter((f) => f.properties.featureType === 'segment');
  const store = loadZoneSamples();

  const pending = segments.filter((seg) => {
    const existing = store.samples[seg.properties.segmentId];
    return !existing || existing.ok !== true || !existing.data;
  });

  console.log(
    `[SAMPLING] Total segmen: ${segments.length}, sudah tersimpan valid: ${segments.length - pending.length}, tersisa: ${pending.length}.`
  );

  for (let i = 0; i < pending.length; i++) {
    const { segmentId, routeId, sampleKm, sampleLat, sampleLng } = pending[i].properties;
    if (i > 0) {
      await delay(DELAY_MS);
    }

    let result;
    try {
      result = await queryZone(sampleLat, sampleLng);
      if (result.rateLimited) {
        console.warn(`[SAMPLING] 429 pada ${segmentId}, menunggu ${result.retryAfterSec}s...`);
        await delay((result.retryAfterSec + 1) * 1000);
        result = await queryZone(sampleLat, sampleLng);
      }
    } catch (err) {
      result = {
        ok: false,
        status: 0,
        error: err.message || 'Network error',
        data: null,
      };
    }

    store.samples[segmentId] = {
      segmentId,
      routeId,
      sampleKm,
      lat: sampleLat,
      lng: sampleLng,
      ok: Boolean(result.ok),
      status: result.status ?? 0,
      error: result.error ?? null,
      fetchedAt: new Date().toISOString(),
      data: result.data ?? null,
    };
    saveZoneSamples(store);

    if ((i + 1) % 10 === 0 || i === pending.length - 1) {
      console.log(`[SAMPLING] Progres ${i + 1}/${pending.length} (${segmentId}: ${result.ok ? 'OK' : result.error})`);
    }
  }

  // Ringkasan per rute
  const byRoute = {};
  for (const seg of segments) {
    const { routeId, segmentId } = seg.properties;
    if (!byRoute[routeId]) {
      byRoute[routeId] = { total: 0, ok: 0, volcano: 0, gmTinggi: 0, gmMenengah: 0, earthquake: 0, tsunami: 0 };
    }
    const r = byRoute[routeId];
    r.total += 1;
    const s = store.samples[segmentId];
    if (s?.ok && s.data) {
      r.ok += 1;
      if (s.data.volcano) r.volcano += 1;
      const unsur = String(s.data.ground_movement?.unsur || '').toLowerCase();
      if (unsur.includes('tinggi')) r.gmTinggi += 1;
      else if (unsur.includes('menengah')) r.gmMenengah += 1;
      if (s.data.earthquake) r.earthquake += 1;
      if (s.data.tsunami) r.tsunami += 1;
    }
  }

  console.log('[SUMMARY] Ringkasan sampling zona per rute:');
  for (const [routeId, stats] of Object.entries(byRoute)) {
    console.log(`  - ${routeId}: ${JSON.stringify(stats)}`);
  }
}

main().catch((err) => {
  console.error('[ERROR] Sampling gagal:', err.message);
  process.exit(1);
});

