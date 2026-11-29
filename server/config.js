import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`DigitalMenu needs Node.js 22.13 or newer (built-in SQLite). You have ${process.versions.node}.`);
  process.exit(1);
}

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');

// Load a local .env file if present (no extra dependency needed).
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const file = path.join(DATA_DIR, '.jwt-secret');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

export const config = {
  // Uncommon default so it doesn't collide with other local dev servers (3000/8000/8080).
  port: Number(process.env.PORT || 4610),
  // Base URL customers reach the menus at; encoded into QR codes. Falls back to the request host.
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, ''),
  jwtSecret: loadSecret(),
  adminEmail: process.env.ADMIN_EMAIL || 'admin@digitalmenu.local',
  adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
  // 'auto' = Claude if credentials are configured, otherwise offline OCR.
  extractEngine: process.env.EXTRACT_ENGINE || 'auto',
  claudeModel: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
  ownerPanelEnabled: process.env.ENABLE_OWNER_PANEL !== 'false',
};
