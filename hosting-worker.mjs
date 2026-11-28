import { createMarketSnapshot } from './market-feeds.mjs';
import assets from 'virtual:portfolio-assets';

const marketSnapshot = createMarketSnapshot();
const marketHeaders = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

export default {
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const { pathname } = new URL(request.url);
    const head = request.method === 'HEAD';
    if (pathname === '/api/market') {
      if (head) return new Response(null, { headers: marketHeaders });
      return Response.json(await marketSnapshot(), { headers: marketHeaders });
    }
    const path = pathname === '/' ? '/index.html' : pathname;
    const asset = Object.hasOwn(assets, path) ? assets[path] : null;
    if (!asset) return new Response('Страница не найдена', { status: 404 });
    return new Response(head ? null : asset.body, {
      headers: {
        'Content-Type': asset.type,
        'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
      },
    });
  },
};
