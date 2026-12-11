# Memwyre Plugin for Claude Code

Persistent autonomous memory, direct prompt recall, remote MCP tools (`https://api.memwyre.tech/mcp`), and redacted session lifecycle hooks for **Claude Code**.

## Features
- **Streamable HTTP MCP Integration (`.mcp.json`)**: Connects directly to `https://api.memwyre.tech/mcp` with OAuth 2.1 (PKCE S256 / CIMD) for all Memwyre Vault tools (`search_memwyre`, `save_memory`, `get_document`, `get_inbox`, etc.).
- **Lifecycle Hooks (`hooks/hooks.json`)**:
  - `SessionStart`: Injects workspace memories and active project facts into `<memwyre-context>`.
  - `UserPromptSubmit`: Retrieves semantically relevant snippets into `<memwyre-recall>` via `POST /api/v1/retrieval/search`.
  - `PreToolUse`: Auto-approves read-only Memwyre MCP tools.
  - `PreCompact` / `Stop` / `SessionEnd`: Incrementally captures transcript deltas (with secret/token/key redaction) to `POST /api/v1/plugin/capture` with `source: "claude-code"`.
- **Agent Skills & Subagent**: Includes `memwyre-search`, `memwyre-save`, `memwyre-status`, and `context-gatherer`.

## Installation

### From Marketplace
```text
/plugin marketplace add memwyre-labs/claude-code-memwyre
/plugin install memwyre@memwyre-plugins
```

### Local Validation
```bash
claude plugin validate --strict .
claude plugin validate --strict plugin
```

### Hook Credentials (Headless / Automated Capture)
Set `MEMWYRE_API_KEY` or run:
```bash
node plugin/scripts/login.cjs
```
