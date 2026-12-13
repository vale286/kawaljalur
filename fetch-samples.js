'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const BASE_URL = 'https://vsi.esdm.go.id/data';
const ENV_PATH = path.join(__dirname, '.env');
const TOKEN_PATH = path.join(__dirname, 'token.json');
const SAMPLES_DIR = path.join(__dirname, 'samples');
const MIN_DELAY_MS = 3500;

/**
 * Parse App ID and Secret Key from .env without printing them.
 * Supports both KEY=VALUE and "App ID: ..." / "Secret Key: ..." formats.
 */
function loadCredentials(envPath) {
  if (!fs.existsSync(envPath)) {
    throw new Error('File .env tidak ditemukan.');
  }

  const raw = fs.readFileSync(envPath, 'utf8');
  let appId = '';
  let secretKey = '';

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eqIdx = trimmed.indexOf('=');
    const colonIdx = trimmed.indexOf(':');

    let key = '';
    let value = '';
    if (eqIdx !== -1 && (colonIdx === -1 || eqIdx < colonIdx)) {
      key = trimmed.slice(0, eqIdx).trim();
      value = trimmed.slice(eqIdx + 1).trim();
    } else if (colonIdx !== -1) {
      key = trimmed.slice(0, colonIdx).trim();
      value = trimmed.slice(colonIdx + 1).trim();
    } else {
      continue;
    }

    value = value.replace(/^['"]|['"]$/g, '');
    const normKey = key.toLowerCase().replace(/[\s_-]+/g, '');

    if (normKey === 'appid' || normKey === 'magmaappid') {
      appId = value;
    } else if (normKey === 'secretkey' || normKey === 'magmasecretkey' || normKey === 'appsecret') {
      secretKey = value;
    }
  }

  if (!appId || !secretKey) {
    throw new Error('App ID atau Secret Key tidak ditemukan di .env.');
  }

  return { appId, secretKey };
}

/**
 * Read stored token from local file if present and non-empty.
 */
function readStoredToken(tokenPath) {
  if (!fs.existsSync(tokenPath)) return null;

  try {
    const data = JSON.parse(fs.readFileSync(tokenPath, 'utf8'));
    if (data && typeof data.token === 'string' && data.token.trim().length > 0) {
      return data;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Check whether stored token metadata indicates expiry.
 * Docs: token expires at 00:00 UTC (07:00 WIB) the day after expired_at date.
 */
function isTokenExpired(tokenData) {
  if (!tokenData || !tokenData.expired_at) return false;
  const datePart = String(tokenData.expired_at).slice(0, 10);
  const parsed = Date.parse(`${datePart}T00:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  const endOfDayUtc = parsed + 24 * 60 * 60 * 1000;
  return Date.now() >= endOfDayUtc;
}

/**
 * Authenticate once against /api/login/stakeholder. Never retries on failure.
 */
async function loginOnce(appId, secretKey) {
  const loginUrl = new URL(`${BASE_URL}/api/login/stakeholder`);
  loginUrl.searchParams.set('app_id', appId);
  loginUrl.searchParams.set('secret_key', secretKey);

  let res;
  try {
    res = await fetch(loginUrl, {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
  } catch (err) {
    throw new Error(`Permintaan login gagal terhubung (${err.code || err.name || 'network error'}).`);
  }

  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }

  if (!res.ok) {
    const serverMsg = body && body.message ? body.message : `HTTP ${res.status}`;
    const retryAfter = res.headers.get('retry-after');
    const suffix = retryAfter ? ` (Retry-After: ${retryAfter}s)` : '';
    throw new Error(`Login gagal [${res.status}]: ${serverMsg}${suffix}`);
  }

  if (!body || typeof body.token !== 'string' || !body.token.trim()) {
    throw new Error('Login gagal: respons tidak berisi token.');
  }

  const record = {
    token: body.token,
    type: body.type || 'Bearer',
    days_remaining: body.days_remaining ?? null,
    expired_at: body.expired_at ?? null,
    saved_at: new Date().toISOString(),
  };

  fs.writeFileSync(TOKEN_PATH, JSON.stringify(record, null, 2) + '\n', {
    encoding: 'utf8',
    mode: 0o600,
  });

  console.log(
    `[AUTH] Login berhasil. Token disimpan ke token.json (days_remaining: ${record.days_remaining}, expired_at: ${record.expired_at}).`
  );
  return record.token;
}

/**
 * Fetch a single documented endpoint once and save JSON output.
 */
async function fetchEndpoint({ name, pathAndQuery, auth }, token) {
  const url = `${BASE_URL}${pathAndQuery}`;
  const headers = { Accept: 'application/json' };
  if (auth) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { method: 'GET', headers });
  const text = await res.text();

  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Respons ${name} bukan JSON valid (HTTP ${res.status}).`);
  }

  const rateHeaders = {};
  for (const h of ['x-ratelimit-limit', 'x-ratelimit-remaining', 'retry-after']) {
    const val = res.headers.get(h);
    if (val !== null) rateHeaders[h] = val;
  }

  if (!res.ok) {
    const msg = json && json.message ? json.message : `HTTP ${res.status}`;
    throw new Error(`Endpoint ${name} gagal [${res.status}]: ${msg}`);
  }

  const outPath = path.join(SAMPLES_DIR, `${name}.json`);
  fs.writeFileSync(outPath, JSON.stringify(json, null, 2) + '\n', 'utf8');

  const countInfo = Array.isArray(json)
    ? `${json.length} item`
    : Array.isArray(json.data)
      ? `${json.data.length} item (total: ${json.meta?.total ?? '?'})`
      : 'object';

  const headerInfo = Object.keys(rateHeaders).length ? ` | headers: ${JSON.stringify(rateHeaders)}` : '';
  console.log(`[OK] ${pathAndQuery} -> samples/${name}.json (${res.status}, ${countInfo})${headerInfo}`);
}

async function main() {
  const stored = readStoredToken(TOKEN_PATH);
  let token = null;
  let justLoggedIn = false;

  if (stored && !isTokenExpired(stored)) {
    token = stored.token;
    console.log(
      `[AUTH] Menggunakan token tersimpan dari token.json (days_remaining: ${stored.days_remaining ?? '?'}, expired_at: ${stored.expired_at ?? '?'}).`
    );
  } else {
    const { appId, secretKey } = loadCredentials(ENV_PATH);
    token = await loginOnce(appId, secretKey);
    justLoggedIn = true;
  }

  fs.mkdirSync(SAMPLES_DIR, { recursive: true });

  const endpoints = [
    { name: 'volcano-list', pathAndQuery: '/api/v2/volcano/list', auth: true },
    { name: 'volcano-var', pathAndQuery: '/api/v2/volcano/var', auth: true },
    { name: 'volcano-ven', pathAndQuery: '/api/v2/volcano/ven?page=1', auth: true },
    { name: 'volcano-vona', pathAndQuery: '/api/v2/volcano/vona', auth: true },
    { name: 'earthquake', pathAndQuery: '/api/v2/earthquake-tsunami', auth: true },
    { name: 'ground-movement', pathAndQuery: '/api/v2/ground-movement', auth: true },
    { name: 'location-zone', pathAndQuery: '/api/public/geohazard/my-location?lat=-7.542&lng=110.446', auth: false },
  ];

  for (let i = 0; i < endpoints.length; i++) {
    if (i > 0 || justLoggedIn) {
      await delay(MIN_DELAY_MS);
    }
    await fetchEndpoint(endpoints[i], token);
  }

  console.log('[DONE] Semua sample berhasil diambil.');
}

main().catch((err) => {
  console.error(`[STOP] ${err.message}`);
  process.exit(1);
});

