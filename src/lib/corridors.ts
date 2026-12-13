import fs from 'node:fs';
import path from 'node:path';
import type { MagmaSnapshot } from './magma-client';
import { evaluateRoute, evaluateSegment } from './rules';
import type { EvaluatedRoute, RouteMeta, ZoneSampleRecord } from './types';

interface CorridorFeature {
  type: 'Feature';
  properties: {
    featureType: 'route' | 'segment';
    corridorId: string;
    corridorName: string;
    routeId: string;
    routeName: string;
    shortLabel?: string;
    isPrimary: boolean;
    originName?: string;
    destinationName?: string;
    distanceKm?: number;
    osrmDistanceKm?: number;
    osrmDurationMin?: number;
    segmentCount?: number;
    segmentIndex?: number;
    segmentId?: string;
    kmStart?: number;
    kmEnd?: number;
    sampleKm?: number;
    sampleLat?: number;
    sampleLng?: number;
  };
  geometry: {
    type: 'LineString';
    coordinates: [number, number][];
  };
}

interface CorridorCollection {
  type: 'FeatureCollection';
  metadata?: {
    source?: string;
    segmentIntervalKm?: number;
    generatedAt?: string;
  };
  features: CorridorFeature[];
}

interface ZoneSampleStore {
  source?: string;
  updatedAt?: string | null;
  samples: Record<string, ZoneSampleRecord>;
}

export function loadCorridorGeoData(): {
  routesMeta: RouteMeta[];
  collection: CorridorCollection;
  zoneStore: ZoneSampleStore;
} {
  const dir = path.join(process.cwd(), 'data', 'corridors');
  const geoPath = path.join(dir, 'corridors.geojson');
  const metaPath = path.join(dir, 'routes.json');
  const zonePath = path.join(dir, 'zone-samples.json');

  if (!fs.existsSync(geoPath) || !fs.existsSync(metaPath)) {
    return {
      routesMeta: [],
      collection: { type: 'FeatureCollection', features: [] },
      zoneStore: { samples: {} },
    };
  }

  const collection = JSON.parse(fs.readFileSync(geoPath, 'utf8')) as CorridorCollection;
  const routesMeta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as RouteMeta[];
  const zoneStore = fs.existsSync(zonePath)
    ? (JSON.parse(fs.readFileSync(zonePath, 'utf8')) as ZoneSampleStore)
    : { samples: {} };

  return { routesMeta, collection, zoneStore };
}

export function buildEvaluatedCorridors(
  snapshot: MagmaSnapshot,
  referenceNowMs?: number
): {
  routes: EvaluatedRoute[];
  zoneUpdatedAt: string | null;
  samplingStats: { total: number; completed: number };
} {
  const { routesMeta, collection, zoneStore } = loadCorridorGeoData();

  const cacheIncomplete =
    snapshot.metas.volcano_list.expired ||
    snapshot.metas.earthquake.expired ||
    snapshot.metas.ground_movement.expired;

  const fullGeometryByRoute = new Map<string, [number, number][]>();
  const segmentFeaturesByRoute = new Map<string, CorridorFeature[]>();

  for (const feat of collection.features) {
    if (feat.properties.featureType === 'route') {
      fullGeometryByRoute.set(feat.properties.routeId, feat.geometry.coordinates);
    } else if (feat.properties.featureType === 'segment') {
      const list = segmentFeaturesByRoute.get(feat.properties.routeId) || [];
      list.push(feat);
      segmentFeaturesByRoute.set(feat.properties.routeId, list);
    }
  }

  let totalSamples = 0;
  let completedSamples = 0;

  const evaluatedRoutes: EvaluatedRoute[] = routesMeta.map((meta) => {
    const segFeats = (segmentFeaturesByRoute.get(meta.routeId) || []).sort(
      (a, b) => (a.properties.segmentIndex ?? 0) - (b.properties.segmentIndex ?? 0)
    );

    const evaluatedSegments = segFeats.map((feat) => {
      const p = feat.properties;
      const segmentId = p.segmentId!;
      const zoneSample = zoneStore.samples[segmentId];
      totalSamples += 1;
      if (zoneSample?.ok && zoneSample.data) {
        completedSamples += 1;
      }

      return evaluateSegment({
        segment: {
          segmentId,
          routeId: p.routeId,
          corridorId: p.corridorId,
          segmentIndex: p.segmentIndex ?? 0,
          kmStart: p.kmStart ?? 0,
          kmEnd: p.kmEnd ?? 0,
          sampleKm: p.sampleKm ?? 0,
          sampleLat: p.sampleLat ?? 0,
          sampleLng: p.sampleLng ?? 0,
          coordinates: feat.geometry.coordinates,
        },
        zoneSample,
        volcanoList: snapshot.volcanoList,
        earthquakes: snapshot.earthquakes,
        groundMovements: snapshot.groundMovements,
        cacheIncomplete,
        referenceNowMs,
      });
    });

    return evaluateRoute(
      meta,
      evaluatedSegments,
      fullGeometryByRoute.get(meta.routeId) || []
    );
  });

  return {
    routes: evaluatedRoutes,
    zoneUpdatedAt: zoneStore.updatedAt ?? null,
    samplingStats: { total: totalSamples, completed: completedSamples },
  };
}

