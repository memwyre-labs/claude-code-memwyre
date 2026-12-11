---
name: memwyre-status
description: Inspect recent Memwyre Vault memories, tags, and pending Inbox approvals across connected workspaces.
---

# Check Memwyre Status

Use `list_memories`, `get_all_tags`, or `get_inbox` on the Memwyre MCP server to review saved memories or pending Inbox items. If hooks are unauthenticated, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/login.cjs"` or export `MEMWYRE_API_KEY`.
