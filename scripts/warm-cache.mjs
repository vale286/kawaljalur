import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import sanitizeHtmlLib from 'sanitize-html';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = 'https://vsi.esdm.go.id/data';
const TOKEN_PATH = process.env.MAGMA_TOKEN_PATH || path.join(ROOT, 'token.json');
const DB_PATH = process.env.SQLITE_DB_PATH || path.join(ROOT, 'data', 'kawaljalur.db');
const SEED_PATH = path.join(ROOT, 'data', 'cache-seed', 'magma-cache-seed.json');
const DELAY_MS = 3500;

const ENDPOINTS = [
  { key: 'volcano_list', path: '/api/v2/volcano/list', ttlMs: 10 * 60 * 1000 },
  { key: 'volcano_var', path: '/api/v2/volcano/var', ttlMs: 15 * 60 * 1000 },
  { key: 'earthquake', path: '/api/v2/earthquake-tsunami', ttlMs: 30 * 60 * 1000 },
  { key: 'ground_movement', path: '/api/v2/ground-movement', ttlMs: 30 * 60 * 1000 },
];

function sanitizeHtml(html) {
  if (!html || typeof html !== 'string') return '';
  return sanitizeHtmlLib(html, {
    allowedTags: ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ul', 'ol', 'li', 'span'],
    allowedAttributes: {},
    disallowedTagsMode: 'discard',
  }).trim();
}

function stripHtml(html) {
  if (!html || typeof html !== 'string') return '';
  return sanitizeHtmlLib(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizePayload(key, raw) {
  if (key === 'earthquake' && raw && typeof raw === 'object' && Array.isArray(raw.data)) {
    return {
      ...raw,
      data: raw.data.map((item) => ({
        ...item,
        deskripsi: sanitizeHtml(item.deskripsi),
        rekomendasi: sanitizeHtml(item.rekomendasi),
      })),
    };
  }
  if (key === 'ground_movement' && raw && typeof raw === 'object' && Array.isArray(raw.data)) {
    return {
      ...raw,
      data: raw.data.map((item) => ({
        ...item,
        deskripsi: stripHtml(item.deskripsi),
        kerentanan: item.kerentanan ? stripHtml(item.kerentanan) : null,
        rekomendasi: item.rekomendasi ? stripHtml(item.rekomendasi) : null,
      })),
    };
  }
  return raw;
}

function readToken() {
  if (!fs.existsSync(TOKEN_PATH)) {
    throw new Error('token.json tidak ditemukan. Tidak melakukan login ulang otomatis.');
  }
  const parsed = JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf8'));
  if (!parsed?.token || typeof parsed.token !== 'string') {
    throw new Error('Token di token.json tidak valid.');
  }
  return parsed.token;
}

async function main() {
  const token = readToken();
  fs.mkdirSync(path.dirname(SEED_PATH), { recursive: true });
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS api_cache (
      endpoint_key TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
  `);

  const seed = {
    source: 'MAGMA Indonesia, PVMBG',
    generatedAt: new Date().toISOString(),
    endpoints: {},
  };

  for (let i = 0; i < ENDPOINTS.length; i++) {
    const ep = ENDPOINTS[i];
    if (i > 0) await delay(DELAY_MS);

    const res = await fetch(`${BASE_URL}${ep.path}`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        if (err?.message) msg += `: ${err.message}`;
      } catch {
        // ignore
      }
      throw new Error(`Gagal mengambil ${ep.path} (${msg}). Berhenti tanpa login ulang.`);
    }

    const raw = await res.json();
    const cleaned = sanitizePayload(ep.key, raw);
    const fetchedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + ep.ttlMs).toISOString();

    seed.endpoints[ep.key] = {
      endpoint: ep.path,
      fetchedAt,
      expiresAt,
      payload: cleaned,
    };

    db.prepare(
      'INSERT OR REPLACE INTO api_cache (endpoint_key, payload_json, fetched_at, expires_at) VALUES (?, ?, ?, ?)'
    ).run(ep.key, JSON.stringify(cleaned), fetchedAt, expiresAt);

    const count = Array.isArray(cleaned)
      ? cleaned.length
      : Array.isArray(cleaned?.data)
        ? cleaned.data.length
        : 1;
    console.log(`[CACHE] ${ep.path} -> OK (${count} item, fetchedAt: ${fetchedAt})`);
  }

  fs.writeFileSync(SEED_PATH, JSON.stringify(seed, null, 2) + '\n', 'utf8');
  console.log(`[DONE] Seed cache disimpan ke data/cache-seed/magma-cache-seed.json dan SQLite.`);
}

main().catch((err) => {
  console.error(`[STOP] ${err.message}`);
  process.exit(1);
});
