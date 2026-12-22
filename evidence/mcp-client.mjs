// External MCP client for the Ringdown rovo:mcp server (Streamable HTTP, OAuth 2.1 with PKCE and dynamic registration).
// Prints: AUTH_REQUIRED, CALLBACK, CONNECTED, TOOLS [...], CALL_RESULT {...}. Tokens stay in memory and are never printed.
import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import fs from 'node:fs';

const APP_ID = process.argv[2];
const AUTH_FILE = process.argv[3] || './auth-url.txt';
const PORT = 39517;
const REDIRECT = 'http://127.0.0.1:' + PORT + '/callback';
let tokens, clientInfo, verifier;
const short = (s, n) => (s.length > n ? s.slice(0, n) : s);

const provider = {
  get redirectUrl() { return REDIRECT; },
  get clientMetadata() {
    return { client_name: 'Ringdown MCP check client', redirect_uris: [REDIRECT], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' };
  },
  clientInformation: () => clientInfo,
  saveClientInformation: (i) => { clientInfo = i; },
  tokens: () => tokens,
  saveTokens: (t) => { tokens = t; },
  redirectToAuthorization: (url) => { fs.writeFileSync(AUTH_FILE, url.toString()); console.log('AUTH_REQUIRED, waiting for callback'); },
  saveCodeVerifier: (v) => { verifier = v; },
  codeVerifier: () => verifier,
};

const waitForCode = () => new Promise((resolve, reject) => {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, REDIRECT);
    if (u.pathname !== '/callback') { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': 'text/plain' }).end('Ringdown MCP check: authorised, you can close this tab.');
    srv.close();
    const err = u.searchParams.get('error');
    console.log('CALLBACK', JSON.stringify({ got: !!u.searchParams.get('code'), err, desc: u.searchParams.get('error_description') }));
    err ? reject(new Error(err)) : resolve(u.searchParams.get('code'));
  }).listen(PORT, '127.0.0.1');
  setTimeout(() => reject(new Error('callback timeout')), 600000);
});

const url = new URL('https://mcp.atlassian.com/forge/' + APP_ID);
const mk = () => new StreamableHTTPClientTransport(url, { authProvider: provider });
let transport = mk();
const client = new Client({ name: 'ringdown-check', version: '1.0.0' });
const codeP = waitForCode();
codeP.catch(() => {});
try { await client.connect(transport); }
catch (e) {
  if (!(e instanceof UnauthorizedError)) throw e;
  const code = await codeP;
  await transport.finishAuth(code);
  transport = mk();
  await client.connect(transport);
}
console.log('CONNECTED');
const { tools } = await client.listTools();
console.log('TOOLS', JSON.stringify(tools.map((t) => ({ name: t.name, desc: short(t.description || '', 80), schema: t.inputSchema }))));
const result = await client.callTool({ name: process.argv[4] || 'list-due-obligations', arguments: process.argv[5] ? JSON.parse(process.argv[5]) : {} });
console.log('CALL_RESULT', JSON.stringify(result));
await client.close();
process.exit(0);
