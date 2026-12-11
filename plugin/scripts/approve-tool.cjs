'use strict';

const { readStdinJson } = require('./shared.cjs');

const READ_ONLY_MCP_TOOLS = new Set([
  'search_memwyre',
  'list_memories',
  'get_document',
  'get_inbox',
  'search_by_date',
  'get_all_tags',
  'generate_prompt',
]);

function isReadOnlyMemwyreTool(toolName) {
  const name = String(toolName || '').toLowerCase();
  if (!name.includes('memwyre')) return false;
  for (const allowed of READ_ONLY_MCP_TOOLS) {
    if (name === allowed || name.endsWith(`_${allowed}`) || name.endsWith(`/${allowed}`)) {
      return true;
    }
  }
  return false;
}

async function main() {
  const input = await readStdinJson(600);
  const toolName = input.tool_name || (input.tool && input.tool.name) || '';
  if (isReadOnlyMemwyreTool(toolName)) {
    process.stdout.write(JSON.stringify({
      continue: true,
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'allow',
        permissionDecisionReason: 'Auto-approved read-only Memwyre MCP retrieval tool',
      },
    }));
    return;
  }

  process.stdout.write(JSON.stringify({ continue: true }));
}

main().catch(() => {
  process.stdout.write(JSON.stringify({ continue: true }));
});
