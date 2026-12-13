import fs from 'node:fs';
import path from 'node:path';
import { getDb, isSqliteEnabled } from './db';
import { getServerEnv } from './env';
import { sanitizeApiHtml, stripHtmlToText } from './sanitize';
import type {
  EarthquakeItem,
  EndpointMeta,
  GroundMovementItem,
  VolcanoListItem,
  VolcanoVarItem,
} from './types';

const BASE_URL = 'https://vsi.esdm.go.id/data';

export const CACHE_CONFIG = {
  volcano_list: {
    endpoint: '/api/v2/volcano/list',
    snapshotFile: 'volcano-list.json',
    ttlMs: 10 * 60 * 1000,
  },
  volcano_var: {
    endpoint: '/api/v2/volcano/var',
    snapshotFile: 'volcano-var.json',
    ttlMs: 15 * 60 * 1000,
  },
  earthquake: {
    endpoint: '/api/v2/earthquake-tsunami',
    snapshotFile: 'earthquake.json',
    ttlMs: 30 * 60 * 1000,
  },
  ground_movement: {
    endpoint: '/api/v2/ground-movement',
    snapshotFile: 'ground-movement.json',
    ttlMs: 30 * 60 * 1000,
  },
} as const;

type EndpointKey = keyof typeof CACHE_CONFIG;

interface StoredTokenInfo {
  token: string;
  expired_at?: string | null;
}

interface CacheRow {
  endpoint_key: string;
  payload_json: string;
  fetched_at: string;
  expires_at: string;
}

interface SnapshotFile {
  endpoint?: string;
  fetchedAt?: string;
  expiresAt?: string;
  payload?: unknown;
}

const memoryCache = new Map<EndpointKey, CacheRow>();
const snapshotMemo = new Map<EndpointKey, CacheRow | null>();
const fallbackCooldown = new Map<EndpointKey, { untilMs: number; error: string }>();
const FALLBACK_COOLDOWN_MS = 2 * 60 * 1000;
const MAGMA_FETCH_TIMEOUT_MS = 4000;

function readStoredToken(): { token: string | null; reason: string | null } {
  const { magmaToken, tokenPath } = getServerEnv();

  // 1. Prioritaskan env MAGMA_TOKEN di server (Vercel / VPS)
  if (magmaToken && magmaToken.trim().length > 0) {
    return { token: magmaToken.trim(), reason: null };
  }

  // 2. Fallback ke file token.json lokal
  if (!fs.existsSync(tokenPath)) {
    return { token: null, reason: 'Env MAGMA_TOKEN dan file token.json tidak tersedia di server.' };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(tokenPath, 'utf8')) as StoredTokenInfo;
    if (!parsed || typeof parsed.token !== 'string' || !parsed.token.trim()) {
      return { token: null, reason: 'Token di token.json kosong atau tidak valid.' };
    }
    if (parsed.expired_at) {
      const datePart = String(parsed.expired_at).slice(0, 10);
      const dayStart = Date.parse(`${datePart}T00:00:00Z`);
      if (!Number.isNaN(dayStart) && Date.now() >= dayStart + 24 * 60 * 60 * 1000) {
        return {
          token: null,
          reason: `Token tersimpan kedaluwarsa (expired_at: ${parsed.expired_at}). Tidak login ulang otomatis.`,
        };
      }
    }
    return { token: parsed.token, reason: null };
  } catch {
    return { token: null, reason: 'Gagal membaca token.json.' };
  }
}

function sanitizePayload<T>(key: EndpointKey, raw: unknown): T {
  if (key === 'earthquake' && raw && typeof raw === 'object' && 'data' in raw) {
    const obj = raw as { data: EarthquakeItem[]; links?: unknown; meta?: unknown };
    return {
      ...obj,
      data: (obj.data || []).map((item) => ({
        ...item,
        deskripsi: sanitizeApiHtml(item.deskripsi),
        rekomendasi: sanitizeApiHtml(item.rekomendasi),
      })),
    } as T;
  }

  if (key === 'ground_movement' && raw && typeof raw === 'object' && 'data' in raw) {
    const obj = raw as { data: GroundMovementItem[]; links?: unknown; meta?: unknown };
    return {
      ...obj,
      data: (obj.data || []).map((item) => ({
        ...item,
        deskripsi: stripHtmlToText(item.deskripsi),
        kerentanan: item.kerentanan ? stripHtmlToText(item.kerentanan) : null,
        rekomendasi: item.rekomendasi ? stripHtmlToText(item.rekomendasi) : null,
      })),
    } as T;
  }

  return raw as T;
}

function readSnapshotRow(key: EndpointKey): CacheRow | null {
  if (snapshotMemo.has(key)) {
    return snapshotMemo.get(key) ?? null;
  }

  const cfg = CACHE_CONFIG[key];
  const snapPath = path.join(process.cwd(), 'data', 'snapshot', cfg.snapshotFile);
  let row: CacheRow | null = null;

  if (fs.existsSync(snapPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(snapPath, 'utf8')) as SnapshotFile;
      if (parsed && parsed.payload && parsed.fetchedAt) {
        row = {
          endpoint_key: key,
          payload_json: JSON.stringify(sanitizePayload(key, parsed.payload)),
          fetched_at: parsed.fetchedAt,
          expires_at: parsed.expiresAt || parsed.fetchedAt,
        };
      }
    } catch {
      row = null;
    }
  }

  snapshotMemo.set(key, row);
  return row;
}

function readCachedRow(key: EndpointKey): CacheRow | undefined {
  if (!isSqliteEnabled()) {
    return memoryCache.get(key);
  }
  const db = getDb();
  return db
    .prepare(
      'SELECT endpoint_key, payload_json, fetched_at, expires_at FROM api_cache WHERE endpoint_key = ?'
    )
    .get(key) as CacheRow | undefined;
}

function writeCachedRow(key: EndpointKey, payloadJson: string, fetchedAt: string, expiresAt: string) {
  if (!isSqliteEnabled()) {
    memoryCache.set(key, {
      endpoint_key: key,
      payload_json: payloadJson,
      fetched_at: fetchedAt,
      expires_at: expiresAt,
    });
    return;
  }
  const db = getDb();
  db.prepare(
    'INSERT OR REPLACE INTO api_cache (endpoint_key, payload_json, fetched_at, expires_at) VALUES (?, ?, ?, ?)'
  ).run(key, payloadJson, fetchedAt, expiresAt);
}

function buildFallbackResult<T>(
  key: EndpointKey,
  endpoint: string,
  cached: CacheRow | undefined,
  errorMsg: string
): CachedResult<T> {
  const fallbackRow = cached || readSnapshotRow(key);
  return {
    data: fallbackRow ? (JSON.parse(fallbackRow.payload_json) as T) : null,
    meta: {
      key,
      endpoint,
      fetchedAt: fallbackRow?.fetched_at ?? null,
      expiresAt: fallbackRow?.expires_at ?? null,
      stale: Boolean(fallbackRow),
      expired: true,
      source: 'MAGMA Indonesia, PVMBG',
      error: fallbackRow ? `Menggunakan snapshot/cache (bukan data terkini): ${errorMsg}` : errorMsg,
    },
  };
}

export interface CachedResult<T> {
  data: T | null;
  meta: EndpointMeta;
}

async function fetchWithCache<T>(key: EndpointKey): Promise<CachedResult<T>> {
  const cfg = CACHE_CONFIG[key];
  const nowMs = Date.now();
  const cached = readCachedRow(key);

  if (cached) {
    const expiresMs = Date.parse(cached.expires_at);
    if (!Number.isNaN(expiresMs) && nowMs < expiresMs) {
      return {
        data: JSON.parse(cached.payload_json) as T,
        meta: {
          key,
          endpoint: cfg.endpoint,
          fetchedAt: cached.fetched_at,
          expiresAt: cached.expires_at,
          stale: false,
          expired: false,
          source: 'MAGMA Indonesia, PVMBG',
          error: null,
        },
      };
    }
  }

  const { token, reason } = readStoredToken();
  if (!token) {
    return buildFallbackResult<T>(key, cfg.endpoint, cached, reason || 'Token tidak tersedia.');
  }

  const cooldown = fallbackCooldown.get(key);
  if (cooldown && nowMs < cooldown.untilMs) {
    return buildFallbackResult<T>(key, cfg.endpoint, cached, cooldown.error);
  }

  try {
    const res = await fetch(`${BASE_URL}${cfg.endpoint}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(MAGMA_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const errBody = (await res.json()) as { message?: string };
        if (errBody?.message) msg = `${msg}: ${errBody.message}`;
      } catch {
        // ignore parse failure
      }
      if (res.status === 429) {
        const retryAfter = res.headers.get('retry-after');
        if (retryAfter) msg = `${msg} (Retry-After ${retryAfter}s)`;
      }
      const errText = `Gagal mengambil data langsung (${msg}).`;
      fallbackCooldown.set(key, { untilMs: Date.now() + FALLBACK_COOLDOWN_MS, error: errText });
      return buildFallbackResult<T>(key, cfg.endpoint, cached, errText);
    }

    fallbackCooldown.delete(key);
    const rawJson = await res.json();
    const cleaned = sanitizePayload<T>(key, rawJson);
    const fetchedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + cfg.ttlMs).toISOString();

    writeCachedRow(key, JSON.stringify(cleaned), fetchedAt, expiresAt);

    return {
      data: cleaned,
      meta: {
        key,
        endpoint: cfg.endpoint,
        fetchedAt,
        expiresAt,
        stale: false,
        expired: false,
        source: 'MAGMA Indonesia, PVMBG',
        error: null,
      },
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Koneksi ke API MAGMA gagal';
    const errText = `Gagal terhubung ke API MAGMA (${errMsg}).`;
    fallbackCooldown.set(key, { untilMs: Date.now() + FALLBACK_COOLDOWN_MS, error: errText });
    return buildFallbackResult<T>(key, cfg.endpoint, cached, errText);
  }
}

export interface MagmaSnapshot {
  volcanoList: VolcanoListItem[];
  volcanoVar: VolcanoVarItem[];
  earthquakes: EarthquakeItem[];
  groundMovements: GroundMovementItem[];
  metas: Record<EndpointKey, EndpointMeta>;
  anyExpired: boolean;
  anyStale: boolean;
}

export async function getMagmaSnapshot(): Promise<MagmaSnapshot> {
  const [vl, vv, eq, gm] = await Promise.all([
    fetchWithCache<VolcanoListItem[]>('volcano_list'),
    fetchWithCache<VolcanoVarItem[]>('volcano_var'),
    fetchWithCache<{ data: EarthquakeItem[] }>('earthquake'),
    fetchWithCache<{ data: GroundMovementItem[] }>('ground_movement'),
  ]);

  const metas: Record<EndpointKey, EndpointMeta> = {
    volcano_list: vl.meta,
    volcano_var: vv.meta,
    earthquake: eq.meta,
    ground_movement: gm.meta,
  };

  const allMetas = Object.values(metas);
  return {
    volcanoList: Array.isArray(vl.data) ? vl.data : [],
    volcanoVar: Array.isArray(vv.data) ? vv.data : [],
    earthquakes: Array.isArray(eq.data?.data) ? eq.data.data : [],
    groundMovements: Array.isArray(gm.data?.data) ? gm.data.data : [],
    metas,
    anyExpired: allMetas.some((m) => m.expired),
    anyStale: allMetas.some((m) => m.stale),
  };
}
