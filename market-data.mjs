import { readFile } from 'node:fs/promises';
import { get as getHttps } from 'node:https';

import { createMarketSnapshot } from './market-feeds.mjs';

async function readMoscowHistory(endpoint) {
  // Moscow Exchange uses the national CA. Apply it only to this HTTPS request.
  const ca = await readFile(new URL('./moex-ca.pem', import.meta.url), 'utf8');
  const response = await new Promise((resolve, reject) => {
    getHttps(endpoint, { ca, signal: AbortSignal.timeout(8000) }, resolve).on('error', reject);
  });
  if (response.statusCode !== 200) {
    response.resume();
    throw new Error('MOEX returned HTTP ' + response.statusCode);
  }
  response.setEncoding('utf8');
  let body = '';
  for await (const chunk of response) body += chunk;
  return JSON.parse(body);
}

const loadSnapshot = createMarketSnapshot(readMoscowHistory);
let pending;
function snapshot() {
  pending ??= loadSnapshot().finally(() => { pending = undefined; });
  return pending;
}

export async function serveMarket(request, response) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (request.method === 'HEAD') {
    response.writeHead(200, headers).end();
    return;
  }
  const result = await snapshot();
  response.writeHead(200, headers).end(JSON.stringify(result));
}

export function marketDataPlugin() {
  function configure(server) {
    server.middlewares.use((request, response, next) => {
      if (request.url?.split('?')[0] !== '/api/market') return next();
      if (!['GET', 'HEAD'].includes(request.method)) {
        response.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
      }
      void serveMarket(request, response).catch(next);
    });
  }
  return { name: 'portfolio-market', configureServer: configure, configurePreviewServer: configure };
}

