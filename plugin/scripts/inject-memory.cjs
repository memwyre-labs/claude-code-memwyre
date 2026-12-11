'use strict';

const { getCredentials, resolveProjectName, readStdinJson, fetchJson } = require('./shared.cjs');

async function main() {
  const input = await readStdinJson(800);
  const creds = getCredentials();
  if (!creds) {
    process.stdout.write(JSON.stringify({
      continue: true,
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: '<memwyre-status>Memwyre hooks are awaiting credentials. Connect via `/mcp` OAuth or set MEMWYRE_API_KEY / run `node "${CLAUDE_PLUGIN_ROOT}/scripts/login.cjs"` for automatic session capture.</memwyre-status>',
      },
    }));
    return;
  }

  const projectName = resolveProjectName(input);
  const url = `${creds.apiUrl}/api/v1/plugin/context?project=${encodeURIComponent(projectName)}&limit=10`;
  const res = await fetchJson(url, {
    headers: {
      Authorization: `Bearer ${creds.apiKey}`,
      'X-Plugin-Source': 'claude-code',
    },
    timeoutMs: 6000,
  });

  if (!res.ok || !res.data) {
    process.stdout.write(JSON.stringify({ continue: true }));
    return;
  }

  const memories = Array.isArray(res.data.memories) ? res.data.memories : [];
  const facts = Array.isArray(res.data.facts) ? res.data.facts : [];
  if (memories.length === 0 && facts.length === 0) {
    process.stdout.write(JSON.stringify({ continue: true }));
    return;
  }

  const sections = [];
  if (facts.length > 0) {
    sections.push('### Known Project Facts\n' + facts.map((f) => `- ${f.content}`).join('\n'));
  }
  if (memories.length > 0) {
    sections.push('### Recent Workspace Memories\n' + memories.map((m) => `- ${m.content}`).join('\n'));
  }

  const contextBlock = [
    `<memwyre-context project="${projectName}">`,
    `## Memwyre Context for ${projectName}`,
    '',
    sections.join('\n\n'),
    '</memwyre-context>',
  ].join('\n');

  process.stdout.write(JSON.stringify({
    continue: true,
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext: contextBlock,
    },
  }));
}

main().catch(() => {
  process.stdout.write(JSON.stringify({ continue: true }));
});
