'use strict';

const fs = require('fs');
const {
  getCredentials,
  resolveProjectName,
  readStdinJson,
  fetchJson,
  redactSecrets,
  readCaptureOffset,
  writeCaptureOffset,
} = require('./shared.cjs');

function extractTextContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && part.type === 'text' && typeof part.text === 'string') return part.text;
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  if (content && typeof content.text === 'string') return content.text;
  return '';
}

function normalizeTranscript(input) {
  let messages = [];
  if (Array.isArray(input.transcript)) {
    messages = input.transcript;
  } else if (input.transcript_path && fs.existsSync(input.transcript_path)) {
    try {
      const raw = fs.readFileSync(input.transcript_path, 'utf8');
      for (const line of raw.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          messages.push(JSON.parse(trimmed));
        } catch {
          // ignore malformed JSONL line
        }
      }
    } catch {
      // ignore read error
    }
  }

  const normalized = [];
  for (const item of messages) {
    if (!item || typeof item !== 'object' || item.isMeta) continue;
    const role = (item.message && item.message.role) || item.role || item.type;
    if (role !== 'user' && role !== 'assistant') continue;
    const rawContent = (item.message && item.message.content) || item.content || item.text || '';
    const text = redactSecrets(extractTextContent(rawContent).trim());
    if (text.length > 0) {
      normalized.push({ role, content: text });
    }
  }
  return normalized;
}

async function main() {
  const input = await readStdinJson(1200);
  if (input.stop_hook_active === true) {
    process.stdout.write(JSON.stringify({ continue: true }));
    return;
  }

  const creds = getCredentials();
  if (!creds) {
    process.stdout.write(JSON.stringify({ continue: true }));
    return;
  }

  const sessionId = String(input.session_id || `claude_${Date.now()}`);
  const projectName = resolveProjectName(input);
  const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const transcript = normalizeTranscript(input);

  const prevCount = readCaptureOffset(sessionId);
  const delta = transcript.slice(prevCount);
  if (delta.length === 0) {
    process.stdout.write(JSON.stringify({ continue: true }));
    return;
  }

  const res = await fetchJson(`${creds.apiUrl}/api/v1/plugin/capture`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.apiKey}`,
      'X-Plugin-Source': 'claude-code',
    },
    body: {
      session_id: sessionId,
      project_name: projectName,
      cwd,
      source: 'claude-code',
      transcript: delta,
    },
    timeoutMs: 8000,
  });

  if (res.ok) {
    writeCaptureOffset(sessionId, transcript.length);
  }

  process.stdout.write(JSON.stringify({ continue: true }));
}

main().catch(() => {
  process.stdout.write(JSON.stringify({ continue: true }));
});
