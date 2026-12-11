'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');

const DEFAULT_API_URL = 'https://api.memwyre.tech';
const DEFAULT_FRONTEND_URL = 'https://app.memwyre.tech';

async function main() {
  const apiKey = process.argv[2] || process.env.MEMWYRE_API_KEY;
  const apiUrl = (process.env.MEMWYRE_API_URL || DEFAULT_API_URL).replace(/\/+$/, '').replace(/\/api\/v1$/, '');
  const frontendUrl = (process.env.MEMWYRE_FRONTEND_URL || DEFAULT_FRONTEND_URL).replace(/\/+$/, '');
  const credsPath = path.join(os.homedir(), '.memwyre', 'credentials.json');

  if (apiKey && (apiKey.startsWith('bv_sk_') || apiKey.startsWith('mw_sk_'))) {
    fs.mkdirSync(path.dirname(credsPath), { recursive: true });
    fs.writeFileSync(credsPath, JSON.stringify({ apiKey, apiUrl }, null, 2), { mode: 0o600 });
    console.log(`Saved Memwyre credentials to ${credsPath}`);
    return;
  }

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, 'http://127.0.0.1');
    const token = reqUrl.searchParams.get('token') || reqUrl.searchParams.get('api_key');
    if (token) {
      fs.mkdirSync(path.dirname(credsPath), { recursive: true });
      fs.writeFileSync(credsPath, JSON.stringify({ apiKey: token, apiUrl }, null, 2), { mode: 0o600 });
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><body><h2>Memwyre authenticated!</h2><p>You can close this window and return to Claude Code.</p></body></html>');
      console.log(`Authenticated! Credentials written to ${credsPath}`);
      server.close(() => process.exit(0));
      return;
    }
    res.writeHead(400);
    res.end('Missing token parameter.');
  });

  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    const loginUrl = `${frontendUrl}/login?cli_port=${port}&client=claude-code`;
    console.log(`Open this URL to authenticate Memwyre:\n  ${loginUrl}`);
  });
}

main().catch((err) => {
  console.error('Login failed:', err && err.message ? err.message : err);
  process.exit(1);
});
