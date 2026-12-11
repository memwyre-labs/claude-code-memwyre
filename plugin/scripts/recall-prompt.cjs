'use strict';

const { getCredentials, resolveProjectName, readStdinJson, fetchJson } = require('./shared.cjs');

async function main() {
  const input = await readStdinJson(800);
  const creds = getCredentials();
  if (!creds) {
    process.stdout.write(JSON.stringify({ continue: true }));
    return;
  }

  const prompt = String(input.prompt || input.userPrompt || input.lastUserInput || '').trim();
  if (prompt.length < 12) {
    process.stdout.write(JSON.stringify({ continue: true }));
    return;
  }

  const projectName = resolveProjectName(input);
  const res = await fetchJson(`${creds.apiUrl}/api/v1/retrieval/search`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.apiKey}`,
      'X-Plugin-Source': 'claude-code-recall',
    },
    body: {
      query: prompt.slice(0, 400),
      workspace_name: projectName,
      top_k: 4,
    },
    timeoutMs: 3500,
  });

  if (!res.ok || !res.data) {
    process.stdout.write(JSON.stringify({ continue: true }));
    return;
  }

  const rawHits = Array.isArray(res.data)
    ? res.data
    : (Array.isArray(res.data.results) ? res.data.results : (Array.isArray(res.data.memories) ? res.data.memories : []));

  const snippets = rawHits
    .filter((h) => h && (h.text || h.content))
    .slice(0, 4)
    .map((h) => `- ${String(h.text || h.content).trim()}`);

  if (snippets.length === 0) {
    process.stdout.write(JSON.stringify({ continue: true }));
    return;
  }

  const recallBlock = [
    `<memwyre-recall project="${projectName}">`,
    'Relevant memories from your Memwyre Vault:',
    snippets.join('\n'),
    '</memwyre-recall>',
  ].join('\n');

  process.stdout.write(JSON.stringify({
    continue: true,
    hookSpecificOutput: {
      hookEventName: 'UserPromptSubmit',
      additionalContext: recallBlock,
    },
  }));
}

main().catch(() => {
  process.stdout.write(JSON.stringify({ continue: true }));
});
