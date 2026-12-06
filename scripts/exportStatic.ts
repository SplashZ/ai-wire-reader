import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveReportsDir } from '../server/env.ts';
import { ReportsStore } from '../server/reportsStore.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const reportsDir = resolveReportsDir(projectRoot);
const publicDir = path.join(projectRoot, 'public');
fs.mkdirSync(publicDir, { recursive: true });

const store = new ReportsStore(reportsDir);
const fullReports = store.getAllFullReports();
const outPath = path.join(publicDir, 'static-reports.json');

const payload = {
  meta: {
    reportsDir,
    dirExists: fs.existsSync(reportsDir),
    isStaticMode: true,
    totalReports: fullReports.length,
    lastScanAt: new Date().toISOString(),
  },
  reports: fullReports,
};

fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf-8');
console.log(`[ai-wire-reader] Exported ${fullReports.length} report(s) to ${outPath}`);
