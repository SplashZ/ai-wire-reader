import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AiSegment, GapLevel, SessionMode } from '../src/lib/types.ts';
import type { ReportsStore, WatchDeltaEvent } from './reportsStore.ts';

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

export function createApiMiddleware(store: ReportsStore) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const urlStr = req.url || '/';
    if (!urlStr.startsWith('/api/')) {
      next();
      return;
    }

    const parsed = new URL(urlStr, 'http://localhost');
    const pathname = parsed.pathname;

    // 1. GET /api/reports -> summaries + meta
    if (pathname === '/api/reports' && req.method === 'GET') {
      sendJson(res, 200, store.getListResponse());
      return;
    }

    // 2. GET /api/reports/:date -> full parsed report + raw markdown
    const detailMatch = pathname.match(/^\/api\/reports\/(\d{4}-\d{2}-\d{2})$/);
    if (detailMatch && req.method === 'GET') {
      const report = store.getReport(detailMatch[1]);
      if (!report) {
        sendJson(res, 404, { error: 'Report not found', date: detailMatch[1] });
        return;
      }
      sendJson(res, 200, report);
      return;
    }

    // 3. GET /api/search -> cross-day multi-dim search
    if (pathname === '/api/search' && req.method === 'GET') {
      const q = parsed.searchParams.get('q') || '';
      const mode = (parsed.searchParams.get('mode') || 'all') as SessionMode | 'all';
      const segment = (parsed.searchParams.get('segment') || 'all') as AiSegment | 'all';
      const gap = (parsed.searchParams.get('gap') || 'all') as GapLevel | 'all';
      const onlyReversal = parsed.searchParams.get('reversal') === '1';
      sendJson(res, 200, store.search({ q, mode, segment, gap, onlyReversal }));
      return;
    }

    // 4. GET /api/events -> SSE live updates with 25s heartbeat
    if (pathname === '/api/events' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      res.write(`event: connected\ndata: ${JSON.stringify({ reportsDir: store.reportsDir })}\n\n`);

      const onDelta = (evt: WatchDeltaEvent) => {
        res.write(`event: delta\ndata: ${JSON.stringify(evt)}\n\n`);
      };
      store.on('delta', onDelta);

      const heartbeat = setInterval(() => {
        res.write(': heartbeat\n\n');
      }, 25000);

      req.on('close', () => {
        clearInterval(heartbeat);
        store.off('delta', onDelta);
      });
      return;
    }

    sendJson(res, 404, { error: 'Not Found' });
  };
}
