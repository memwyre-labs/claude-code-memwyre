'use strict';

/**
 * Shared Memwyre credentials, workspace resolution, HTTP client,
 * incremental capture state, and secret redaction helpers for Claude Code.
 * Zero external dependencies — uses built-in Node 18+ APIs only.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const DEFAULT_API_URL = 'https://api.memwyre.tech';
const CREDENTIALS_PATH = path.join(os.homedir(), '.memwyre', 'credentials.json');
const CAPTURE_STATE_DIR = path.join(os.homedir(), '.memwyre', 'capture-state');

function normalizeApiUrl(rawUrl) {
  return String(rawUrl || DEFAULT_API_URL)
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api\/v1$/, '') || DEFAULT_API_URL;
}

function getCredentials() {
  const envKey = process.env.MEMWYRE_API_KEY && process.env.MEMWYRE_API_KEY.trim();
  const envUrl = process.env.MEMWYRE_API_URL && process.env.MEMWYRE_API_URL.trim();

  if (envKey) {
    return {
      apiKey: envKey,
      apiUrl: normalizeApiUrl(envUrl || DEFAULT_API_URL),
    };
  }

  try {
    if (fs.existsSync(CREDENTIALS_PATH)) {
      const creds = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
      const apiKey = String(creds.apiKey || creds.api_key || '').trim();
      if (apiKey) {
        return {
          apiKey,
          apiUrl: normalizeApiUrl(envUrl || creds.apiUrl || creds.api_url || creds.hostUrl || DEFAULT_API_URL),
        };
      }
    }
  } catch {
    // ignore malformed credentials file
  }

  return null;
}

function resolveProjectName(input = {}) {
  const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const base = path.basename(cwd);
  return (base && base !== '/' && base !== '\\') ? base : 'default';
}

function readStdinJson(timeoutMs = 1500) {
  return new Promise((resolve) => {
    let raw = '';
    const timer = setTimeout(() => resolve({}), timeoutMs);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      raw += chunk;
    });
    process.stdin.on('end', () => {
      clearTimeout(timer);
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({ rawText: raw });
      }
    });
    process.stdin.on('error', () => {
      clearTimeout(timer);
      resolve({});
    });
  });
}

async function fetchJson(url, { method = 'GET', headers = {}, body = null, timeoutMs = 8000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: body != null ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, error: err && err.message ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}

const SECRET_PATTERNS = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
  /\b(?:bv|mw)_sk_[A-Za-z0-9_\-]{8,}\b/g,
  /\bsk-(?:proj-|ant-api\d*-)?[A-Za-z0-9_\-]{16,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9_]{16,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /(Bearer\s+)[A-Za-z0-9._\-]{16,}/gi,
  /((?:api[_-]?key|secret|token|password)\s*[:=]\s*["']?)[A-Za-z0-9._\-/+]{10,}(["']?)/gi,
];

function redactSecrets(text) {
  if (typeof text !== 'string') return '';
  let out = text;
  out = out.replace(SECRET_PATTERNS[0], '[REDACTED_PRIVATE_KEY]');
  out = out.replace(SECRET_PATTERNS[1], '[REDACTED_MEMWYRE_KEY]');
  out = out.replace(SECRET_PATTERNS[2], '[REDACTED_API_KEY]');
  out = out.replace(SECRET_PATTERNS[3], '[REDACTED_GITHUB_TOKEN]');
  out = out.replace(SECRET_PATTERNS[4], '[REDACTED_AWS_KEY]');
  out = out.replace(SECRET_PATTERNS[5], '[REDACTED_JWT]');
  out = out.replace(SECRET_PATTERNS[6], '$1[REDACTED_TOKEN]');
  out = out.replace(SECRET_PATTERNS[7], '$1[REDACTED_SECRET]$2');
  return out;
}

function getSessionStateKey(sessionId) {
  return crypto.createHash('sha256').update(String(sessionId || 'default')).digest('hex').slice(0, 24);
}

function readCaptureOffset(sessionId) {
  try {
    const file = path.join(CAPTURE_STATE_DIR, `${getSessionStateKey(sessionId)}.json`);
    if (fs.existsSync(file)) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      return Number.isFinite(data.capturedCount) ? data.capturedCount : 0;
    }
  } catch {
    // ignore
  }
  return 0;
}

function writeCaptureOffset(sessionId, capturedCount) {
  try {
    fs.mkdirSync(CAPTURE_STATE_DIR, { recursive: true });
    const file = path.join(CAPTURE_STATE_DIR, `${getSessionStateKey(sessionId)}.json`);
    fs.writeFileSync(file, JSON.stringify({ sessionId, capturedCount, updatedAt: new Date().toISOString() }), { mode: 0o600 });
  } catch {
    // ignore
  }
}

module.exports = {
  getCredentials,
  resolveProjectName,
  readStdinJson,
  fetchJson,
  redactSecrets,
  readCaptureOffset,
  writeCaptureOffset,
};
