import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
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

function openNativeFolderDialog(initialDir?: string): Promise<{ canceled: boolean; path?: string; error?: string }> {
  return new Promise((resolve) => {
    if (process.platform === 'win32') {
      const safeInit = (initialDir && fs.existsSync(initialDir) ? initialDir : '').replace(/'/g, "''");
      const psScript = [
        '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
        'Add-Type -AssemblyName System.Windows.Forms',
        '$owner = New-Object System.Windows.Forms.Form',
        '$owner.TopMost = $true',
        '$owner.StartPosition = "Manual"',
        '$owner.Location = New-Object System.Drawing.Point(-32000, -32000)',
        '$owner.ShowInTaskbar = $false',
        '$owner.Show()',
        '$dlg = New-Object System.Windows.Forms.FolderBrowserDialog',
        '$dlg.Description = "Select ai-wire reports directory (or workspace root containing reports/)"',
        '$dlg.ShowNewFolderButton = $false',
        safeInit ? `$dlg.SelectedPath = '${safeInit}'` : '',
        '$res = $dlg.ShowDialog($owner)',
        '$owner.Close()',
        '$owner.Dispose()',
        'if ($res -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $dlg.SelectedPath }',
      ]
        .filter(Boolean)
        .join('; ');

      execFile(
        'powershell.exe',
        ['-NoProfile', '-STA', '-Command', psScript],
        { encoding: 'utf8', timeout: 120000 },
        (err, stdout) => {
          if (err) {
            resolve({ canceled: true, error: err.message });
            return;
          }
          const picked = stdout.trim();
          if (!picked) resolve({ canceled: true });
          else resolve({ canceled: false, path: picked });
        },
      );
      return;
    }

    if (process.platform === 'darwin') {
      execFile(
        'osascript',
        ['-e', 'POSIX path of (choose folder with prompt "Select ai-wire reports directory")'],
        { encoding: 'utf8', timeout: 120000 },
        (err, stdout) => {
          if (err) {
            resolve({ canceled: true });
            return;
          }
          const picked = stdout.trim();
          resolve(picked ? { canceled: false, path: picked } : { canceled: true });
        },
      );
      return;
    }

    execFile(
      'zenity',
      ['--file-selection', '--directory', '--title=Select ai-wire reports directory'],
      { encoding: 'utf8', timeout: 120000 },
      (err, stdout) => {
        if (err) {
          resolve({ canceled: true, error: 'System folder dialog unavailable; please paste the folder path directly.' });
          return;
        }
        const picked = stdout.trim();
        resolve(picked ? { canceled: false, path: picked } : { canceled: true });
      },
    );
  });
}

function hasDateMdFiles(dir: string): boolean {
  try {
    return fs.readdirSync(dir).some((f) => DATE_MD_RE.test(f));
  } catch {
    return false;
  }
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

    // 4. POST /api/config/reports-dir -> hot-switch watched reports directory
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
          // Smart UX: if user picked a project root containing a reports/ subfolder, enter it automatically
          if (!hasDateMdFiles(target)) {
            const subReports = path.join(target, 'reports');
            if (fs.existsSync(subReports) && fs.statSync(subReports).isDirectory()) {
              target = subReports;
              resolvedNote = '已自动识别并定位到该目录下的 reports/ 子目录';
            }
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

    // 5. POST /api/pick-dir -> open native OS folder chooser dialog
    if (pathname === '/api/pick-dir' && req.method === 'POST') {
      openNativeFolderDialog(store.reportsDir)
        .then((result) => sendJson(res, 200, result))
        .catch((err: unknown) =>
          sendJson(res, 500, { canceled: true, error: err instanceof Error ? err.message : String(err) }),
        );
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
