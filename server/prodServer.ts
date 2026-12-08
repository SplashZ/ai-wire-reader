import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolvePort, resolveReportsDir } from './env.ts';
import { createApiMiddleware } from './httpHandler.ts';
import { ReportsStore } from './reportsStore.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');
const reportsDir = resolveReportsDir(projectRoot);

function resolveCliPort(fallback: number, argv: string[] = process.argv): number {
  const idx = argv.findIndex((a) => a === '--port' || a.startsWith('--port='));
  if (idx >= 0) {
    const token = argv[idx];
    const raw = token.includes('=') ? token.slice(token.indexOf('=') + 1) : argv[idx + 1];
    const num = Number(raw);
    if (Number.isInteger(num) && num > 0 && num < 65536) return num;
  }
  return fallback;
}

function canBind(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', (err: NodeJS.ErrnoException) => {
      // Ignore IPv6 unavailable on IPv4-only hosts
      if (err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT') {
        resolve(true);
        return;
      }
      resolve(false);
    });
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen({ port, host, exclusive: true });
  });
}

async function findFreePort(startPort: number, maxAttempts = 30): Promise<number> {
  for (let offset = 0; offset <= maxAttempts; offset++) {
    const candidate = startPort + offset;
    // Probe BOTH IPv4 and IPv6 loopback so Windows dual-stack never silently collides
    // with an IPv6-only Vite/Next server on localhost.
    const [ok4, ok6] = await Promise.all([
      canBind(candidate, '127.0.0.1'),
      canBind(candidate, '::1'),
    ]);
    if (ok4 && ok6) return candidate;
  }
  throw new Error(`No free port found in range ${startPort}-${startPort + maxAttempts}`);
}

function openBrowser(url: string): void {
  try {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // non-fatal if browser open fails in headless env
  }
}

const initialPort = resolveCliPort(resolvePort(projectRoot));
const shouldOpen = process.argv.includes('--open') && !process.argv.includes('--no-open');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const store = new ReportsStore(reportsDir);
store.startWatching();
const apiHandler = createApiMiddleware(store, projectRoot);

const server = http.createServer((req, res) => {
  apiHandler(req, res, () => {
    const urlPath = (req.url || '/').split('?')[0];
    const safeRel = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
    let filePath = path.join(distDir, safeRel === '/' || safeRel === '\\' ? 'index.html' : safeRel);

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('dist/ not found. Run `npm run build` first.');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const headers: Record<string, string> = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
    };
    if (ext === '.html') {
      headers['Cache-Control'] = 'no-store, no-cache, must-revalidate';
    } else if (urlPath.startsWith('/assets/')) {
      headers['Cache-Control'] = 'public, max-age=31536000, immutable';
    }
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
});

let shuttingDown = false;
function shutdown(): void {
  if (shuttingDown) return;
  shuttingDown = true;
  store.close();
  server.closeAllConnections();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) {
  process.on(sig, shutdown);
}

async function start(): Promise<void> {
  const freePort = await findFreePort(initialPort);
  if (freePort !== initialPort) {
    console.log(`  [ai-wire-reader] Port ${initialPort} is in use; switched to ${freePort}.`);
  }

  server.once('listening', () => {
    const localUrl = `http://localhost:${freePort}/`;
    console.log(`\n  ai-wire-reader running (read-only):`);
    console.log(`  -> Local:   ${localUrl}`);
    const nets = os.networkInterfaces();
    for (const list of Object.values(nets)) {
      for (const addr of list || []) {
        if (addr.family === 'IPv4' && !addr.internal) {
          console.log(`  -> Network: http://${addr.address}:${freePort}/`);
        }
      }
    }
    console.log(`  -> Reports: ${reportsDir || '(unconfigured - select in UI)'}`);
    console.log(`  -> Press Ctrl+C or close window to stop.\n`);
    if (shouldOpen) {
      openBrowser(localUrl);
    }
  });

  server.once('error', (err: NodeJS.ErrnoException) => {
    // Fallback to IPv4-only if dual-stack :: is unavailable
    if (err.code === 'EAFNOSUPPORT' || err.code === 'EADDRNOTAVAIL') {
      server.listen({ port: freePort, host: '0.0.0.0' });
      return;
    }
    console.error(`[ai-wire-reader] Failed to start server: ${err.message}`);
    store.close();
    process.exit(1);
  });

  // Dual-stack bind serves both IPv6 localhost (::1) and IPv4 (127.0.0.1 / LAN)
  server.listen({ port: freePort, host: '::', ipv6Only: false });
}

start().catch((err: unknown) => {
  console.error(`[ai-wire-reader] ${err instanceof Error ? err.message : String(err)}`);
  store.close();
  process.exit(1);
});
