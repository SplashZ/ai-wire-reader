import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolvePort, resolveReportsDir } from './env.ts';
import { createApiMiddleware } from './httpHandler.ts';
import { ReportsStore } from './reportsStore.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');
const reportsDir = resolveReportsDir(projectRoot);
const port = resolvePort(projectRoot);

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
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`\n  ai-wire-reader running (read-only):`);
  console.log(`  ➜ Local:   http://localhost:${port}/`);
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const addr of list || []) {
      if (addr.family === 'IPv4' && !addr.internal) {
        console.log(`  ➜ Network: http://${addr.address}:${port}/`);
      }
    }
  }
  console.log(`  ➜ Reports: ${reportsDir || '(unconfigured — select in UI)'}\n`);
});

process.on('SIGINT', () => {
  store.close();
  server.closeAllConnections();
  server.close(() => process.exit(0));
});
