import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveMarket } from './market-data.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), 'dist');
const host = '127.0.0.1';
const port = 4173;
const address = 'http://' + host + ':' + port + '/';
const autoOpen = process.argv.includes('--open') && process.platform === 'win32';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
if (!existsSync(resolve(root, 'index.html'))) {
  console.error('Сначала соберите приложение: pnpm run build');
  process.exit(1);
}
const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://' + host).pathname);
    if (pathname === '/api/market') return await serveMarket(request, response);
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'X-Portfolio-App': 'mvp' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
});
function openBrowser() {
  if (!autoOpen) return;
  const browser = spawn('explorer.exe', [address], { detached: true, stdio: 'ignore', windowsHide: true });
  browser.on('error', () => console.log('Откройте приложение в браузере: ' + address));
  browser.unref();
}
server.on('error', async error => {
  if (error.code === 'EADDRINUSE' && autoOpen) {
    try {
      const response = await fetch(address, { method: 'HEAD', signal: AbortSignal.timeout(2000) });
      if (response.ok && response.headers.get('X-Portfolio-App') === 'mvp') {
        openBrowser();
        return;
      }
    } catch {
      // Show the port error if the running process cannot be identified.
    }
  }
  console.error(error.code === 'EADDRINUSE' ? 'Порт 4173 уже занят.' : error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log('Мой инвестиционный портфель: ' + address);
  openBrowser();
});
