import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  evaluateSegment,
  evaluateRoute,
  matchVolcanoByName,
  parseMagmaDateTimeMs,
  LABEL_TEXT,
} = require('../.tmp-test/rules.js');
const { sanitizeApiHtml, stripHtmlToText } = require('../.tmp-test/sanitize.js');

const BASE_SEG = {
  segmentId: 'test-seg-000',
  routeId: 'yog-smg-magelang',
  corridorId: 'yogya-semarang',
  segmentIndex: 0,
  kmStart: 0,
  kmEnd: 2,
  sampleKm: 1,
  sampleLat: -7.542,
  sampleLng: 110.446,
  coordinates: [
    [110.44, -7.54],
    [110.45, -7.55],
  ],
};

const VOLCANO_LIST = [
  {
    ga_code: 'MER',
    smithsonian_id: 263250,
    ga_nama_gapi: 'Merapi',
    ga_kab_gapi: 'Sleman',
    ga_prov_gapi: 'DI Yogyakarta',
    ga_koter_gapi: 'Yogyakarta',
    ga_elev_gapi: 2968,
    ga_lon_gapi: 110.442,
    ga_lat_gapi: -7.542,
    ga_status: 3,
    has_vona: true,
    url: 'https://vsi.esdm.go.id/data/api/v2/volcano/var/MER',
    since: { date: '2026-12-01', timezone_type: 7, timezone: 'Asia/Jakarta' },
  },
  {
    ga_code: 'TAG',
    smithsonian_id: 263090,
    ga_nama_gapi: 'Tangkubanparahu',
    ga_kab_gapi: 'Subang',
    ga_prov_gapi: 'Jawa Barat',
    ga_koter_gapi: 'Bandung',
    ga_elev_gapi: 2084,
    ga_lon_gapi: 107.6,
    ga_lat_gapi: -6.77,
    ga_status: 1,
    has_vona: false,
    url: 'https://vsi.esdm.go.id/data/api/v2/volcano/var/TAG',
    since: { date: '2026-12-01', timezone_type: 7, timezone: 'Asia/Jakarta' },
  },
];

const OK_EMPTY_ZONE = {
  segmentId: 'test-seg-000',
  routeId: 'yog-smg-magelang',
  sampleKm: 1,
  lat: -7.542,
  lng: 110.446,
  ok: true,
  fetchedAt: '2026-12-12T10:00:00.000Z',
  data: {
    provinsi: 'JAWA TENGAH',
    kab_kota: 'MAGELANG',
    volcano: null,
    volcano_advisory: null,
    ground_movement: null,
    earthquake: null,
    tsunami: null,
  },
};

const NOW_MS = Date.parse('2026-12-12T12:00:00Z');

test('Prioritas Eskalasi: segmen di zona KRB gunung api Level III atau IV', () => {
  const res = evaluateSegment({
    segment: BASE_SEG,
    zoneSample: {
      ...OK_EMPTY_ZONE,
      data: {
        ...OK_EMPTY_ZONE.data,
        volcano: { id: 254, namobj: 'MERAPI', indga: 3, remark: 'sering terlanda awan panas' },
      },
    },
    volcanoList: VOLCANO_LIST,
    earthquakes: [],
    groundMovements: [],
    cacheIncomplete: false,
    referenceNowMs: NOW_MS,
  });

  assert.equal(res.label, 'prioritas_eskalasi');
  assert.equal(LABEL_TEXT[res.label], 'Prioritas Eskalasi');
  assert.equal(res.matchedVolcano?.status, 3);
  assert.ok(res.reasons.some((r) => r.includes('Level III (Siaga)')));
});

test('Perlu Ditinjau: segmen di zona KRB gunung api Level I atau II', () => {
  const res = evaluateSegment({
    segment: BASE_SEG,
    zoneSample: {
      ...OK_EMPTY_ZONE,
      data: {
        ...OK_EMPTY_ZONE.data,
        volcano: { id: 100, namobj: 'TANGKUBAN PARAHU', indga: 2 },
      },
    },
    volcanoList: VOLCANO_LIST,
    earthquakes: [],
    groundMovements: [],
    cacheIncomplete: false,
    referenceNowMs: NOW_MS,
  });

  assert.equal(res.label, 'perlu_ditinjau');
  assert.equal(res.matchedVolcano?.code, 'TAG');
  assert.ok(res.reasons.some((r) => r.includes('Level I (Normal)')));
});

test('Perlu Ditinjau: kerentanan gerakan tanah Tinggi', () => {
  const res = evaluateSegment({
    segment: BASE_SEG,
    zoneSample: {
      ...OK_EMPTY_ZONE,
      data: {
        ...OK_EMPTY_ZONE.data,
        ground_movement: { unsur: 'Tinggi', wilayah: 'Jawa Tengah', zona: '004' },
      },
    },
    volcanoList: VOLCANO_LIST,
    earthquakes: [],
    groundMovements: [],
    cacheIncomplete: false,
    referenceNowMs: NOW_MS,
  });

  assert.equal(res.label, 'perlu_ditinjau');
  assert.ok(res.reasons.some((r) => r.includes('unsur Tinggi')));
});

test('Perlu Ditinjau: kejadian gempa <= 30 hari dalam radius <= 10 km', () => {
  const res = evaluateSegment({
    segment: BASE_SEG,
    zoneSample: OK_EMPTY_ZONE,
    volcanoList: VOLCANO_LIST,
    earthquakes: [
      {
        id: 'eq-near',
        judul: 'Gempa Dekat Magelang',
        deskripsi: '<p>Test</p>',
        rekomendasi: '<p>Waspada</p>',
        date: '2026-12-01 10:00:00',
        local_datetime: '2026-12-01 10:00:00',
        time_zone: 'WIB',
        magnitude: 4.2,
        kedalaman: 10,
        latitude: -7.55,
        longitude: 110.45,
        lokasi: 'Magelang',
        kota_terdekat: 'Magelang',
        zone: 'WIB',
        intensitas: 'III MMI',
        berpotensi_tsunami: false,
        url: 'https://vsi.esdm.go.id/test',
        thumbnail: null,
      },
    ],
    groundMovements: [],
    cacheIncomplete: false,
    referenceNowMs: NOW_MS,
  });

  assert.equal(res.label, 'perlu_ditinjau');
  assert.equal(res.nearbyIncidents.length, 1);
  assert.ok(res.nearbyIncidents[0].distanceKm <= 10);
});

test('Batas 30 hari dan 10 km: kejadian > 30 hari atau > 10 km tidak memicu Perlu Ditinjau', () => {
  const res = evaluateSegment({
    segment: BASE_SEG,
    zoneSample: OK_EMPTY_ZONE,
    volcanoList: VOLCANO_LIST,
    earthquakes: [
      {
        id: 'eq-old',
        judul: 'Gempa Lama',
        deskripsi: '',
        rekomendasi: '',
        date: '2026-11-01 10:00:00',
        local_datetime: '2026-11-01 10:00:00',
        time_zone: 'WIB',
        magnitude: 5.0,
        kedalaman: 10,
        latitude: -7.542,
        longitude: 110.446,
        lokasi: 'Magelang',
        kota_terdekat: 'Magelang',
        zone: 'WIB',
        intensitas: null,
        berpotensi_tsunami: false,
        url: 'https://vsi.esdm.go.id/test',
        thumbnail: null,
      },
    ],
    groundMovements: [
      {
        id: 'gm-far',
        judul: 'Longsor Jauh',
        pelapor: 'Tim',
        local_datetime: '2026-12-10 10:00:00',
        updated_at: '2026-12-10 11:00:00',
        time_zone: 'WIB',
        iso_datetime: '2026-12-10T10:00:00+07:00',
        latitude: -7.8,
        longitude: 110.8,
        provinsi: 'JAWA TENGAH',
        kabupaten_kota: 'KLATEN',
        kecamatan: 'X',
        kelurahan: 'Y',
        deskripsi: 'Test',
        kerentanan: null,
        rekomendasi: null,
        url: 'https://vsi.esdm.go.id/gm',
        thumbnail: null,
      },
    ],
    cacheIncomplete: false,
    referenceNowMs: NOW_MS,
  });

  assert.equal(res.label, 'tidak_terpapar');
  assert.equal(res.nearbyIncidents.length, 0);
});

test('Kerentanan Menengah, zona gempa, tsunami, dan volcano_advisory tidak menaikkan label', () => {
  const res = evaluateSegment({
    segment: BASE_SEG,
    zoneSample: {
      ...OK_EMPTY_ZONE,
      data: {
        ...OK_EMPTY_ZONE.data,
        volcano: null,
        volcano_advisory: { namobj: 'Pemodelan Lahar Merapi', remark: 'survei deliniasi akurat masih berlangsung' },
        ground_movement: { unsur: 'Menengah', wilayah: 'Jawa Tengah', zona: '002' },
        earthquake: { kelas: 'Kawasan Rawan Bencana Gempabumi Rendah', namobj: 'V-VI MMI' },
        tsunami: { unsur: 'Rendah', wilayah: 'Pesisir' },
      },
    },
    volcanoList: VOLCANO_LIST,
    earthquakes: [],
    groundMovements: [],
    cacheIncomplete: false,
    referenceNowMs: NOW_MS,
  });

  assert.equal(res.label, 'tidak_terpapar');
  assert.equal(res.advisoryNotes.length, 4);
  assert.ok(res.advisoryNotes.some((n) => n.includes('bukan KRB')));
});

test('Data Belum Lengkap: cek zona gagal, nama gunung tidak cocok, atau cache kedaluwarsa', () => {
  const failedZone = evaluateSegment({
    segment: BASE_SEG,
    zoneSample: { ...OK_EMPTY_ZONE, ok: false, data: null, error: 'HTTP 500' },
    volcanoList: VOLCANO_LIST,
    earthquakes: [],
    groundMovements: [],
    cacheIncomplete: false,
    referenceNowMs: NOW_MS,
  });
  assert.equal(failedZone.label, 'data_belum_lengkap');

  const unmatchedVolcano = evaluateSegment({
    segment: BASE_SEG,
    zoneSample: {
      ...OK_EMPTY_ZONE,
      data: { ...OK_EMPTY_ZONE.data, volcano: { namobj: 'GUNUNG TIDAK DIKENAL', indga: 2 } },
    },
    volcanoList: VOLCANO_LIST,
    earthquakes: [],
    groundMovements: [],
    cacheIncomplete: false,
    referenceNowMs: NOW_MS,
  });
  assert.equal(unmatchedVolcano.label, 'data_belum_lengkap');
  assert.equal(matchVolcanoByName('GUNUNG TIDAK DIKENAL', VOLCANO_LIST), null);

  const expiredCache = evaluateSegment({
    segment: BASE_SEG,
    zoneSample: OK_EMPTY_ZONE,
    volcanoList: VOLCANO_LIST,
    earthquakes: [],
    groundMovements: [],
    cacheIncomplete: true,
    referenceNowMs: NOW_MS,
  });
  assert.equal(expiredCache.label, 'data_belum_lengkap');
});

test('Label rute mengikuti segmen dengan label tertinggi dan menghitung KM per label', () => {
  const seg1 = evaluateSegment({
    segment: { ...BASE_SEG, segmentId: 's1', kmStart: 0, kmEnd: 2 },
    zoneSample: OK_EMPTY_ZONE,
    volcanoList: VOLCANO_LIST,
    earthquakes: [],
    groundMovements: [],
    cacheIncomplete: false,
    referenceNowMs: NOW_MS,
  });
  const seg2 = evaluateSegment({
    segment: { ...BASE_SEG, segmentId: 's2', segmentIndex: 1, kmStart: 2, kmEnd: 4 },
    zoneSample: {
      ...OK_EMPTY_ZONE,
      data: { ...OK_EMPTY_ZONE.data, volcano: { namobj: 'MERAPI', indga: 3 } },
    },
    volcanoList: VOLCANO_LIST,
    earthquakes: [],
    groundMovements: [],
    cacheIncomplete: false,
    referenceNowMs: NOW_MS,
  });

  const route = evaluateRoute(
    {
      corridorId: 'yogya-semarang',
      corridorName: 'Yogyakarta – Semarang',
      routeId: 'yog-smg-magelang',
      routeName: 'Via Magelang',
      shortLabel: 'Magelang',
      isPrimary: true,
      originName: 'Yogyakarta',
      destinationName: 'Semarang',
      distanceKm: 4,
      osrmDistanceKm: 4,
      osrmDurationMin: 6,
      segmentCount: 2,
    },
    [seg1, seg2],
    [
      [110.44, -7.54],
      [110.45, -7.55],
    ]
  );

  assert.equal(route.label, 'prioritas_eskalasi');
  assert.equal(route.kmByLabel.tidak_terpapar, 2);
  assert.equal(route.kmByLabel.prioritas_eskalasi, 2);
});

test('Sanitasi HTML menghapus script/event handler dan parsing waktu WIB/ISO akurat', () => {
  const clean = sanitizeApiHtml('<p onclick="alert(1)">Aman</p><script>evil()</script>');
  assert.equal(clean, '<p>Aman</p>');
  assert.equal(stripHtmlToText('<b>Halo</b> <script>x</script> Dunia'), 'Halo Dunia');
  assert.equal(
    parseMagmaDateTimeMs(null, '2026-12-12 07:00:00', 'WIB'),
    Date.parse('2026-12-12T00:00:00Z')
  );
});

