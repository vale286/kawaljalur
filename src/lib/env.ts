import fs from 'node:fs';
import path from 'node:path';

interface EnvConfig {
  magmaAppId: string;
  magmaSecretKey: string;
  magmaToken: string;
  demoUser: string;
  demoPassword: string;
  sessionSecret: string;
  sqliteDbPath: string;
  tokenPath: string;
  isVercel: boolean;
}

let cachedEnv: EnvConfig | null = null;

function parseDotEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed: Record<string, string> = {};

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
    const norm = key.toLowerCase().replace(/[\s-]+/g, '_');
    parsed[norm] = value;
  }

  return parsed;
}

export function getServerEnv(): EnvConfig {
  if (cachedEnv) return cachedEnv;

  const root = process.cwd();
  const dotEnv = parseDotEnvFile(path.join(root, '.env'));

  const magmaAppId = process.env.MAGMA_APP_ID || dotEnv.magma_app_id || dotEnv.app_id || '';
  const magmaSecretKey =
    process.env.MAGMA_SECRET_KEY || dotEnv.magma_secret_key || dotEnv.secret_key || dotEnv.app_secret || '';
  const magmaToken = process.env.MAGMA_TOKEN || dotEnv.magma_token || '';
  const demoUser = process.env.DEMO_DISPATCHER_USER || dotEnv.demo_dispatcher_user || '';
  const demoPassword = process.env.DEMO_DISPATCHER_PASSWORD || dotEnv.demo_dispatcher_password || '';
  const sessionSecret = process.env.SESSION_SECRET || dotEnv.session_secret || '';
  const sqliteDbPath =
    process.env.SQLITE_DB_PATH || dotEnv.sqlite_db_path || path.join(root, 'data', 'kawaljalur.db');
  const tokenPath =
    process.env.MAGMA_TOKEN_PATH || dotEnv.magma_token_path || path.join(root, 'token.json');
  const isVercel = Boolean(
    process.env.VERCEL || process.env.VERCEL_ENV || process.env.DISABLE_SQLITE === '1'
  );

  cachedEnv = {
    magmaAppId,
    magmaSecretKey,
    magmaToken,
    demoUser,
    demoPassword,
    sessionSecret,
    sqliteDbPath,
    tokenPath,
    isVercel,
  };

  return cachedEnv;
}

