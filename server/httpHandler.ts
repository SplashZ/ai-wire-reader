import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AiSegment, GapLevel, SessionMode } from '../src/lib/types.ts';
import { saveReportsDir } from './env.ts';
import type { ReportsStore, WatchDeltaEvent } from './reportsStore.ts';

const DATE_MD_RE = /^\d{4}-\d{2}-\d{2}\.md$/;

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > 64 * 1024) {
        reject(new Error('Body too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8').trim();
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function countDateMdFiles(dir: string): number {
  try {
    let count = 0;
    for (const f of fs.readdirSync(dir)) {
      if (DATE_MD_RE.test(f)) count++;
    }
    return count;
  } catch {
    return 0;
  }
}

function hasReportsSubdir(dir: string): boolean {
  try {
    const sub = path.join(dir, 'reports');
    return fs.existsSync(sub) && fs.statSync(sub).isDirectory();
  } catch {
    return false;
  }
}

function listWindowsDrives(): Array<{ name: string; path: string; mdCount: number; hasReportsSub: boolean }> {
  const drives: Array<{ name: string; path: string; mdCount: number; hasReportsSub: boolean }> = [];
  for (let code = 65; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    const root = `${letter}:\\`;
    try {
      if (fs.existsSync(root)) {
        drives.push({ name: root, path: root, mdCount: 0, hasReportsSub: false });
      }
    } catch {
      // skip inaccessible drive
    }
  }
  return drives;
}

function listLocalDirectories(rawDir: string | null, projectRoot?: string) {
  const quickPaths: Array<{ label: string; path: string }> = [];
  if (process.platform === 'win32') {
    quickPaths.push({ label: '全部磁盘', path: '__ROOT__' });
  } else {
    quickPaths.push({ label: '根目录 /', path: '/' });
  }

  const workspaceParent = projectRoot ? path.dirname(projectRoot) : '';
  if (workspaceParent && fs.existsSync(workspaceParent)) {
    quickPaths.push({ label: path.basename(workspaceParent) || workspaceParent, path: workspaceParent });
  }
  const home = os.homedir();
  if (home && fs.existsSync(home)) {
    quickPaths.push({ label: '用户主目录', path: home });
  }

  // Default initial browse location: workspaceParent if available, else drive root
  let target = (rawDir || '').trim();
  if (!target) {
    target = workspaceParent && fs.existsSync(workspaceParent) ? workspaceParent : '__ROOT__';
  }

  if (target === '__ROOT__') {
    if (process.platform === 'win32') {
      return {
        current: '',
        parent: null,
        currentMdCount: 0,
        quickPaths,
        entries: listWindowsDrives(),
      };
    }
    target = '/';
  }

  const resolved = path.resolve(target);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    return {
      error: `目录不存在或无访问权限：${resolved}`,
      current: '',
      parent: null,
      currentMdCount: 0,
      quickPaths,
      entries: process.platform === 'win32' ? listWindowsDrives() : [],
    };
  }

  const parentRaw = path.dirname(resolved);
  let parent: string | null = null;
  if (parentRaw !== resolved) {
    parent = parentRaw;
  } else if (process.platform === 'win32') {
    parent = '__ROOT__';
  }

  const entries: Array<{ name: string; path: string; mdCount: number; hasReportsSub: boolean }> = [];
  try {
    const dirents = fs.readdirSync(resolved, { withFileTypes: true });
    // Avoid heavy scanning inside giant system directories
    const inspectChildren = dirents.length <= 120;
    for (const d of dirents) {
      if (!d.isDirectory()) continue;
      if (d.name.startsWith('$') || d.name === 'node_modules' || d.name === '.git' || d.name === 'System Volume Information') {
        continue;
      }
      const childPath = path.join(resolved, d.name);
      const mdCount = inspectChildren ? countDateMdFiles(childPath) : 0;
      const hasRep = inspectChildren ? hasReportsSubdir(childPath) : false;
      entries.push({
        name: d.name,
        path: childPath,
        mdCount,
        hasReportsSub: hasRep,
      });
    }
  } catch {
    // permission denied on some system dirs
  }

  entries.sort((a, b) => {
    const aScore = (a.mdCount > 0 ? 4 : 0) + (a.name.toLowerCase() === 'reports' ? 3 : 0) + (a.hasReportsSub ? 2 : 0);
    const bScore = (b.mdCount > 0 ? 4 : 0) + (b.name.toLowerCase() === 'reports' ? 3 : 0) + (b.hasReportsSub ? 2 : 0);
    if (aScore !== bScore) return bScore - aScore;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });

  return {
    current: resolved,
    parent,
    currentMdCount: countDateMdFiles(resolved),
    quickPaths,
    entries,
  };
}

export function createApiMiddleware(store: ReportsStore, projectRoot?: string) {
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

    // 4. GET /api/fs/list -> fast in-app local folder browser (zero OS dialog hangs)
    if (pathname === '/api/fs/list' && req.method === 'GET') {
      const dirParam = parsed.searchParams.get('dir');
      sendJson(res, 200, listLocalDirectories(dirParam, projectRoot));
      return;
    }

    // 5. POST /api/config/reports-dir -> hot-switch watched reports directory
    if (pathname === '/api/config/reports-dir' && req.method === 'POST') {
      readJsonBody(req)
        .then((body) => {
          const rawDir = String(body.reportsDir || '').trim();
          if (!rawDir) {
            sendJson(res, 400, { error: '请输入有效的 reports 目录路径' });
            return;
          }
          let target = path.resolve(projectRoot || process.cwd(), rawDir);
          if (!fs.existsSync(target)) {
            sendJson(res, 400, { error: `目录不存在：${target}` });
            return;
          }
          if (!fs.statSync(target).isDirectory()) {
            sendJson(res, 400, { error: `该路径不是文件夹：${target}` });
            return;
          }

          let resolvedNote = '';
          if (countDateMdFiles(target) === 0 && hasReportsSubdir(target)) {
            target = path.join(target, 'reports');
            resolvedNote = '已自动识别并定位到该目录下的 reports/ 子目录';
          }

          store.setReportsDir(target);
          if (projectRoot) {
            try {
              saveReportsDir(projectRoot, target);
            } catch {
              // non-fatal
            }
          }
          sendJson(res, 200, {
            ...store.getListResponse(),
            resolvedNote,
          });
        })
        .catch(() => {
          sendJson(res, 400, { error: '请求体格式错误' });
        });
      return;
    }

    // 6. GET /api/events -> SSE live updates with 25s heartbeat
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
