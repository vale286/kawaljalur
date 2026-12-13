import distance from '@turf/distance';
import { point } from '@turf/helpers';
import type {
  EarthquakeItem,
  EvaluatedRoute,
  GroundMovementItem,
  NearbyIncidentSummary,
  RiskLabel,
  RouteMeta,
  SegmentEvaluation,
  VolcanoListItem,
  ZoneSampleRecord,
} from './types';

export const INCIDENT_WINDOW_DAYS = 30;
export const INCIDENT_RADIUS_KM = 10;

export const LABEL_RANK: Record<RiskLabel, number> = {
  tidak_terpapar: 0,
  data_belum_lengkap: 1,
  perlu_ditinjau: 2,
  prioritas_eskalasi: 3,
};

export const LABEL_TEXT: Record<RiskLabel, string> = {
  prioritas_eskalasi: 'Prioritas Eskalasi',
  perlu_ditinjau: 'Perlu Ditinjau',
  data_belum_lengkap: 'Data Belum Lengkap',
  tidak_terpapar: 'Tidak Terpapar',
};

const TZ_OFFSET_MAP: Record<string, string> = {
  WIB: '+07:00',
  WITA: '+08:00',
  WIT: '+09:00',
};

export function normalizeVolcanoName(name: string | null | undefined): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/^g\.?\s+/i, '')
    .replace(/^gunung\s+/i, '')
    .replace(/[^a-z0-9]/g, '');
}

const VOLCANO_ALIASES: Record<string, string> = {
  tangkubanparahu: 'tangkubanparahu',
  tangkubanperahu: 'tangkubanparahu',
  cereme: 'ciremai',
  ciremai: 'ciremai',
  anakrakatau: 'anakkrakatau',
  rakata: 'anakkrakatau',
};

export function matchVolcanoByName(
  zoneVolcanoName: string | null | undefined,
  volcanoList: VolcanoListItem[]
): VolcanoListItem | null {
  const norm = normalizeVolcanoName(zoneVolcanoName);
  if (!norm) return null;
  const canonical = VOLCANO_ALIASES[norm] || norm;

  for (const v of volcanoList) {
    const vNorm = normalizeVolcanoName(v.ga_nama_gapi);
    const vCanonical = VOLCANO_ALIASES[vNorm] || vNorm;
    if (vCanonical === canonical) {
      return v;
    }
  }
  return null;
}

export function parseMagmaDateTimeMs(
  isoDatetime?: string | null,
  localDatetime?: string | null,
  timeZone?: string | null
): number | null {
  if (isoDatetime) {
    const t = Date.parse(isoDatetime);
    if (!Number.isNaN(t)) return t;
  }
  if (localDatetime) {
    const trimmed = localDatetime.trim().replace(' ', 'T');
    const offset = TZ_OFFSET_MAP[(timeZone || 'WIB').toUpperCase()] || '+07:00';
    const t = Date.parse(`${trimmed}${offset}`);
    if (!Number.isNaN(t)) return t;
  }
  return null;
}

export interface EvaluationInput {
  segment: {
    segmentId: string;
    routeId: string;
    corridorId: string;
    segmentIndex: number;
    kmStart: number;
    kmEnd: number;
    sampleKm: number;
    sampleLat: number;
    sampleLng: number;
    coordinates: [number, number][];
  };
  zoneSample: ZoneSampleRecord | null | undefined;
  volcanoList: VolcanoListItem[];
  earthquakes: EarthquakeItem[];
  groundMovements: GroundMovementItem[];
  cacheIncomplete: boolean;
  referenceNowMs?: number;
}

export function evaluateSegment(input: EvaluationInput): SegmentEvaluation {
  const {
    segment,
    zoneSample,
    volcanoList,
    earthquakes,
    groundMovements,
    cacheIncomplete,
    referenceNowMs = Date.now(),
  } = input;

  const samplePt = point([segment.sampleLng, segment.sampleLat]);
  const windowMs = INCIDENT_WINDOW_DAYS * 24 * 60 * 60 * 1000;

  const nearbyIncidents: NearbyIncidentSummary[] = [];

  for (const eq of earthquakes) {
    if (typeof eq.latitude !== 'number' || typeof eq.longitude !== 'number') continue;
    const eqMs = parseMagmaDateTimeMs(null, eq.local_datetime || eq.date, eq.time_zone || eq.zone || 'WIB');
    if (eqMs === null) continue;
    const ageMs = referenceNowMs - eqMs;
    if (ageMs < 0 || ageMs > windowMs) continue;

    const distKm = Math.round(distance(samplePt, point([eq.longitude, eq.latitude]), { units: 'kilometers' }) * 100) / 100;
    if (distKm <= INCIDENT_RADIUS_KM) {
      nearbyIncidents.push({
        type: 'earthquake',
        id: eq.id,
        title: eq.judul,
        distanceKm: distKm,
        eventTime: eq.local_datetime || eq.date,
        timeZone: eq.time_zone || eq.zone || 'WIB',
        daysAgo: Math.floor(ageMs / (24 * 60 * 60 * 1000)),
        magnitude: eq.magnitude,
        depthKm: eq.kedalaman,
        tsunamiPotential: eq.berpotensi_tsunami,
        url: eq.url,
      });
    }
  }

  for (const gm of groundMovements) {
    if (typeof gm.latitude !== 'number' || typeof gm.longitude !== 'number') continue;
    const gmMs = parseMagmaDateTimeMs(gm.iso_datetime, gm.local_datetime, gm.time_zone || 'WIB');
    if (gmMs === null) continue;
    const ageMs = referenceNowMs - gmMs;
    if (ageMs < 0 || ageMs > windowMs) continue;

    const distKm = Math.round(distance(samplePt, point([gm.longitude, gm.latitude]), { units: 'kilometers' }) * 100) / 100;
    if (distKm <= INCIDENT_RADIUS_KM) {
      nearbyIncidents.push({
        type: 'ground_movement',
        id: gm.id,
        title: gm.judul,
        distanceKm: distKm,
        eventTime: gm.local_datetime,
        timeZone: gm.time_zone || 'WIB',
        daysAgo: Math.floor(ageMs / (24 * 60 * 60 * 1000)),
        province: gm.provinsi,
        url: gm.url,
      });
    }
  }

  nearbyIncidents.sort((a, b) => a.distanceKm - b.distanceKm);

  const zoneOk = Boolean(zoneSample && zoneSample.ok && zoneSample.data);
  const zoneData = zoneOk ? zoneSample!.data! : null;

  let matchedVolcano: SegmentEvaluation['matchedVolcano'] = null;
  let volcanoUnmatched = false;

  if (zoneData?.volcano) {
    const vName = zoneData.volcano.namobj;
    const found = matchVolcanoByName(vName, volcanoList);
    if (found) {
      matchedVolcano = {
        code: found.ga_code,
        name: found.ga_nama_gapi,
        status: found.ga_status,
        sinceDate: found.since?.date ?? null,
        timezone: found.since?.timezone ?? null,
      };
    } else if (volcanoList.length > 0) {
      volcanoUnmatched = true;
    }
  }

  const escalationReasons: string[] = [];
  const reviewReasons: string[] = [];
  const incompleteReasons: string[] = [];
  const advisoryNotes: string[] = [];

  if (zoneData?.volcano) {
    const krbLevel = zoneData.volcano.indga ? `KRB ${zoneData.volcano.indga}` : 'KRB gunung api';
    const vTitle = zoneData.volcano.namobj || 'Gunung api';
    if (matchedVolcano && (matchedVolcano.status === 3 || matchedVolcano.status === 4)) {
      const levelStr = matchedVolcano.status === 4 ? 'Level IV (Awas)' : 'Level III (Siaga)';
      escalationReasons.push(
        `Titik sampel berada di zona ${krbLevel} G. ${matchedVolcano.name} yang saat ini berstatus ${levelStr}.`
      );
    } else if (matchedVolcano && (matchedVolcano.status === 1 || matchedVolcano.status === 2)) {
      const levelStr = matchedVolcano.status === 2 ? 'Level II (Waspada)' : 'Level I (Normal)';
      reviewReasons.push(
        `Titik sampel berada di zona ${krbLevel} G. ${matchedVolcano.name} (status ${levelStr}).`
      );
    } else if (volcanoUnmatched) {
      incompleteReasons.push(
        `Titik sampel berada di zona ${krbLevel} (${vTitle}), tetapi nama gunung tidak dapat dicocokkan ke daftar gunung api aktif MAGMA.`
      );
    }
  }

  if (zoneData?.ground_movement) {
    const unsur = String(zoneData.ground_movement.unsur || '').trim();
    if (unsur.toLowerCase() === 'tinggi') {
      reviewReasons.push(
        `Titik sampel berada di zona kerentanan gerakan tanah unsur Tinggi (${zoneData.ground_movement.wilayah || 'wilayah terkait'}).`
      );
    } else if (unsur) {
      advisoryNotes.push(
        `Kerentanan gerakan tanah: ${unsur}${zoneData.ground_movement.zona ? ` (Zona ${zoneData.ground_movement.zona})` : ''}.`
      );
    }
  }

  if (nearbyIncidents.length > 0) {
    for (const inc of nearbyIncidents) {
      const kind = inc.type === 'earthquake' ? 'Gempa bumi' : 'Gerakan tanah';
      reviewReasons.push(
        `${kind} dalam ${INCIDENT_WINDOW_DAYS} hari terakhir pada jarak ${inc.distanceKm} km: ${inc.title} (${inc.eventTime} ${inc.timeZone}).`
      );
    }
  }

  if (zoneData?.earthquake) {
    advisoryNotes.push(
      `Zona gempa (informasi): ${zoneData.earthquake.kelas || 'Terdata'}${zoneData.earthquake.namobj ? ` — ${zoneData.earthquake.namobj}` : ''}.`
    );
  }

  if (zoneData?.tsunami) {
    advisoryNotes.push(
      `Zona tsunami (informasi): ${zoneData.tsunami.unsur || 'Terdata'}${zoneData.tsunami.wilayah ? ` (${zoneData.tsunami.wilayah})` : ''}.`
    );
  }

  if (zoneData?.volcano_advisory) {
    advisoryNotes.push(
      `Volcano advisory (bukan KRB, informasi): ${zoneData.volcano_advisory.namobj || 'Pemodelan'} — ${zoneData.volcano_advisory.remark || 'survei deliniasi akurat masih berlangsung'}.`
    );
  }

  if (!zoneOk) {
    incompleteReasons.push(
      zoneSample?.error
        ? `Cek zona lokasi gagal (${zoneSample.error}).`
        : 'Data cek zona lokasi belum tersedia untuk titik sampel ini.'
    );
  }

  if (cacheIncomplete) {
    incompleteReasons.push('Sebagian data live MAGMA kedaluwarsa atau belum tersedia saat evaluasi.');
  }

  let label: RiskLabel;
  let reasons: string[];

  if (escalationReasons.length > 0) {
    label = 'prioritas_eskalasi';
    reasons = [...escalationReasons, ...reviewReasons, ...incompleteReasons];
  } else if (reviewReasons.length > 0) {
    label = 'perlu_ditinjau';
    reasons = [...reviewReasons, ...incompleteReasons];
  } else if (incompleteReasons.length > 0) {
    label = 'data_belum_lengkap';
    reasons = incompleteReasons;
  } else {
    label = 'tidak_terpapar';
    reasons = [
      'Data zona dan kejadian MAGMA lengkap; tidak ada pemicu KRB gunung api, kerentanan gerakan tanah Tinggi, maupun kejadian 30 hari terakhir dalam radius 10 km.',
    ];
  }

  return {
    segmentId: segment.segmentId,
    routeId: segment.routeId,
    corridorId: segment.corridorId,
    segmentIndex: segment.segmentIndex,
    kmStart: segment.kmStart,
    kmEnd: segment.kmEnd,
    sampleKm: segment.sampleKm,
    sampleLat: segment.sampleLat,
    sampleLng: segment.sampleLng,
    label,
    reasons,
    advisoryNotes,
    zoneOk,
    zoneFetchedAt: zoneSample?.fetchedAt ?? null,
    zoneData,
    matchedVolcano,
    nearbyIncidents,
    closestIncidentKm: nearbyIncidents.length > 0 ? nearbyIncidents[0].distanceKm : null,
    coordinates: segment.coordinates,
  };
}

export function pickHighestLabel(labels: RiskLabel[]): RiskLabel {
  let highest: RiskLabel = 'tidak_terpapar';
  for (const label of labels) {
    if (LABEL_RANK[label] > LABEL_RANK[highest]) {
      highest = label;
    }
  }
  return highest;
}

export function evaluateRoute(
  meta: RouteMeta,
  segments: SegmentEvaluation[],
  fullGeometry: [number, number][]
): EvaluatedRoute {
  const kmByLabel: Record<RiskLabel, number> = {
    prioritas_eskalasi: 0,
    perlu_ditinjau: 0,
    data_belum_lengkap: 0,
    tidak_terpapar: 0,
  };

  const segmentCountByLabel: Record<RiskLabel, number> = {
    prioritas_eskalasi: 0,
    perlu_ditinjau: 0,
    data_belum_lengkap: 0,
    tidak_terpapar: 0,
  };

  const topReasonSet = new Set<string>();

  for (const seg of segments) {
    const segLen = Math.max(0, Math.round((seg.kmEnd - seg.kmStart) * 100) / 100);
    kmByLabel[seg.label] = Math.round((kmByLabel[seg.label] + segLen) * 100) / 100;
    segmentCountByLabel[seg.label] += 1;
    if (seg.label === 'prioritas_eskalasi' || seg.label === 'perlu_ditinjau') {
      for (const r of seg.reasons) {
        if (topReasonSet.size < 4) topReasonSet.add(r);
      }
    }
  }

  const label = pickHighestLabel(segments.map((s) => s.label));
  if (topReasonSet.size === 0 && segments.length > 0) {
    for (const seg of segments) {
      if (seg.label === label && seg.reasons[0]) {
        topReasonSet.add(seg.reasons[0]);
        break;
      }
    }
  }

  return {
    ...meta,
    label,
    kmByLabel,
    segmentCountByLabel,
    topReasons: Array.from(topReasonSet),
    segments,
    fullGeometry,
  };
}

