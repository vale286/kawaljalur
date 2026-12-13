export type RiskLabel =
  | 'prioritas_eskalasi'
  | 'perlu_ditinjau'
  | 'data_belum_lengkap'
  | 'tidak_terpapar';

export interface VolcanoListItem {
  ga_code: string;
  smithsonian_id: number;
  ga_nama_gapi: string;
  ga_kab_gapi: string;
  ga_prov_gapi: string;
  ga_koter_gapi: string;
  ga_elev_gapi: number;
  ga_lon_gapi: number;
  ga_lat_gapi: number;
  ga_status: number;
  has_vona: boolean;
  url: string;
  since?: {
    date?: string;
    timezone_type?: number;
    timezone?: string;
  };
}

export interface VolcanoVarItem {
  gunung_api: {
    code: string;
    nama: string;
    deskripsi: string;
    status: number;
    koordinat: {
      latitude: number;
      longitude: number;
    };
    elevation: number;
  };
  laporan_terakhir: {
    noticenumber: string;
    tanggal: string;
    dibuat_oleh: string;
    visual?: {
      deskripsi?: string;
      lainnya?: string;
      foto?: string | null;
    };
    klimatologi?: {
      deskripsi?: string;
    };
    gempa?: {
      deskripsi?: string[];
      grafik?: string;
    };
    rekomendasi?: string;
  };
  url: string;
  share?: {
    url?: string;
    description?: string;
    photo?: string | null;
  };
}

export interface EarthquakeItem {
  id: string;
  judul: string;
  deskripsi: string;
  rekomendasi: string;
  date: string;
  local_datetime: string;
  time_zone: string;
  magnitude: number;
  kedalaman: number;
  latitude: number;
  longitude: number;
  lokasi: string;
  kota_terdekat: string;
  zone: string;
  intensitas: string | null;
  berpotensi_tsunami: boolean;
  url: string;
  thumbnail: string | null;
  share?: {
    url?: string;
    description?: string;
  };
}

export interface GroundMovementItem {
  id: string;
  judul: string;
  pelapor: string;
  local_datetime: string;
  updated_at: string;
  time_zone: string;
  iso_datetime: string;
  latitude: number;
  longitude: number;
  provinsi: string;
  kabupaten_kota: string;
  kecamatan: string;
  kelurahan: string;
  deskripsi: string;
  kerentanan: string | null;
  rekomendasi: string | null;
  url: string;
  thumbnail: string | null;
  share?: {
    url?: string;
    description?: string;
  };
}

export interface LocationZoneData {
  provinsi: string | null;
  kab_kota: string | null;
  volcano: {
    id?: number;
    object_id1?: number;
    namobj?: string;
    fcode?: string;
    lcode?: string;
    remark?: string;
    indga?: number;
  } | null;
  volcano_advisory: {
    id?: number;
    namobj?: string;
    remark?: string;
    indga?: number;
    [key: string]: unknown;
  } | null;
  ground_movement: {
    id?: number;
    objectid?: number;
    unsur?: string;
    keterangan?: string;
    wilayah?: string;
    zona?: string;
    lcode?: string;
  } | null;
  earthquake: {
    objectid?: number;
    krbid?: string;
    kelas?: string;
    namobj?: string;
    lcode?: string;
    fcode?: string;
  } | null;
  tsunami: {
    unsur?: string;
    wilayah?: string;
    tahun?: string | number;
    [key: string]: unknown;
  } | null;
}

export interface ZoneSampleRecord {
  segmentId: string;
  routeId: string;
  sampleKm: number;
  lat: number;
  lng: number;
  ok: boolean;
  status?: number;
  error?: string | null;
  fetchedAt: string | null;
  data: LocationZoneData | null;
}

export interface NearbyIncidentSummary {
  type: 'earthquake' | 'ground_movement';
  id: string;
  title: string;
  distanceKm: number;
  eventTime: string;
  timeZone: string;
  daysAgo: number;
  magnitude?: number;
  depthKm?: number;
  tsunamiPotential?: boolean;
  province?: string;
  url?: string;
}

export interface SegmentEvaluation {
  segmentId: string;
  routeId: string;
  corridorId: string;
  segmentIndex: number;
  kmStart: number;
  kmEnd: number;
  sampleKm: number;
  sampleLat: number;
  sampleLng: number;
  label: RiskLabel;
  reasons: string[];
  advisoryNotes: string[];
  zoneOk: boolean;
  zoneFetchedAt: string | null;
  zoneData: LocationZoneData | null;
  matchedVolcano: {
    code: string;
    name: string;
    status: number;
    sinceDate: string | null;
    timezone: string | null;
  } | null;
  nearbyIncidents: NearbyIncidentSummary[];
  closestIncidentKm: number | null;
  coordinates: [number, number][];
}

export interface RouteMeta {
  corridorId: string;
  corridorName: string;
  routeId: string;
  routeName: string;
  shortLabel: string;
  isPrimary: boolean;
  originName: string;
  destinationName: string;
  distanceKm: number;
  osrmDistanceKm: number;
  osrmDurationMin: number;
  segmentCount: number;
}

export interface EvaluatedRoute extends RouteMeta {
  label: RiskLabel;
  kmByLabel: Record<RiskLabel, number>;
  segmentCountByLabel: Record<RiskLabel, number>;
  topReasons: string[];
  segments: SegmentEvaluation[];
  fullGeometry: [number, number][];
}

export interface EndpointMeta {
  key: string;
  endpoint: string;
  fetchedAt: string | null;
  expiresAt: string | null;
  stale: boolean;
  expired: boolean;
  source: 'MAGMA Indonesia, PVMBG';
  error: string | null;
}

export interface ShipmentRecord {
  id: string;
  corridorId: string;
  routeId: string;
  cargoType: string;
  departureAt: string;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export type DecisionAction = 'berangkat' | 'ganti_rute' | 'tunda';

export interface DecisionLogRecord {
  id: string;
  shipmentId: string;
  corridorId: string;
  routeId: string;
  action: DecisionAction;
  reason: string;
  routeLabel: RiskLabel;
  summaryText: string;
  decidedBy: string;
  decidedAt: string;
}

