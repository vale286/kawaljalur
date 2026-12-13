import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import { getServerEnv } from './env';

let dbInstance: DatabaseSyncType | null = null;

export function isSqliteEnabled(): boolean {
  return !getServerEnv().isVercel;
}

export function getDb(): DatabaseSyncType {
  if (!isSqliteEnabled()) {
    throw new Error('SQLite dinonaktifkan di lingkungan serverless Vercel.');
  }

  if (dbInstance) return dbInstance;

  const { sqliteDbPath } = getServerEnv();
  const dir = path.dirname(sqliteDbPath);
  fs.mkdirSync(dir, { recursive: true });

  const sqliteMod = process.getBuiltinModule?.('node:sqlite') as
    | typeof import('node:sqlite')
    | undefined;
  if (!sqliteMod?.DatabaseSync) {
    throw new Error('Modul bawaan node:sqlite tidak tersedia pada runtime Node.js ini.');
  }

  const db = new sqliteMod.DatabaseSync(sqliteDbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS api_cache (
      endpoint_key TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shipments (
      id TEXT PRIMARY KEY,
      corridor_id TEXT NOT NULL,
      route_id TEXT NOT NULL,
      cargo_type TEXT NOT NULL,
      departure_at TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS decision_logs (
      id TEXT PRIMARY KEY,
      shipment_id TEXT NOT NULL,
      corridor_id TEXT NOT NULL,
      route_id TEXT NOT NULL,
      action TEXT NOT NULL,
      reason TEXT NOT NULL,
      route_label TEXT NOT NULL,
      summary_text TEXT NOT NULL,
      decided_by TEXT NOT NULL,
      decided_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      ip TEXT PRIMARY KEY,
      fail_count INTEGER NOT NULL,
      first_fail_at INTEGER NOT NULL,
      locked_until INTEGER NOT NULL
    );
  `);

  dbInstance = db;
  return dbInstance;
}
