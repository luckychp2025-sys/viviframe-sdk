import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { makeGrokRequest, parseGrokResult } from '../src/conversation.js';
const root = fileURLToPath(new URL('../dist/', import.meta.url)),
  port = Number(process.env.PORT || 4173),
  key = process.env.XAI_API_KEY || '';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};
let last = [],
  active = false;
const json = (res, status, obj) => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
};
const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host;
    if (!['127.0.0.1:' + port, 'localhost:' + port].includes(host))
      return json(res, 403, { error: 'Local host only' });
    const u = new URL(req.url, 'http://127.0.0.1:' + port);
    if (u.pathname === '/api/reply') {
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json'
      )
        return json(res, 403, { error: 'Same-origin JSON POST required' });
      if (!key)
        return json(res, 503, {
          error: 'Grok is disabled — set XAI_API_KEY on local server; no credentials in browser.'
        });
      last = last.filter((t) => Date.now() - t < 60000);
      if (active || last.length >= 6) return json(res, 429, { error: 'Local request limit reached' });
      let chunks = [],
        size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 16000) return json(res, 413, { error: 'Request too large' });
        chunks.push(chunk);
      }
      let payload, request;
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString());
        request = makeGrokRequest(payload.message, payload.history, payload.profile);
      } catch {
        return json(res, 400, { error: 'Invalid message, history or profile' });
      }
      if (active || last.length >= 6) return json(res, 429, { error: 'Local request limit reached' });
      active = true;
      last.push(Date.now());
      try {
        const r = await fetch('https://api.grok.com/v1/responses', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
          signal: AbortSignal.timeout(30000)
        });
        if (!r.ok) return json(res, 502, { error: 'Grok API error (' + r.status + ')' });
        const reply = parseGrokResult(await r.json());
        return json(res, 200, { reply });
      } catch {
        return json(res, 502, { error: 'Grok response unavailable or invalid' });
      } finally {
        active = false;
      }
    }
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    const target = path.resolve(root, rel);
    if (!target.startsWith(path.resolve(root) + path.sep)) return json(res, 403, { error: 'Invalid path' });
    const data = await fs.readFile(target);
    res.writeHead(200, {
      'content-type': types[path.extname(target)] || 'application/octet-stream',
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store'
    });
    res.end(data);
  } catch {
    return json(res, 404, { error: 'Not found' });
  }
});
server.listen(port, '127.0.0.1', () =>
  console.log(
    'ViviFrame local server: http://127.0.0.1:' +
      port +
      ' | Grok ' +
      (key ? 'enabled (usage billed by provider)' : 'disabled')
  )
);
