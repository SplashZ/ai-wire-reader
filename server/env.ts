import fs from 'node:fs';
import path from 'node:path';

const READER_CONFIG_FILE = '.reader-config.json';

export function loadDotEnv(projectRoot: string): Record<string, string> {
  const envPath = path.join(projectRoot, '.env');
  const out: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return out;
  try {
    const content = fs.readFileSync(envPath, 'utf-8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      out[key] = val;
    }
  } catch {
    // ignore malformed .env
  }
  return out;
}

export function loadSavedReportsDir(projectRoot: string): string | null {
  const cfgPath = path.join(projectRoot, READER_CONFIG_FILE);
  if (!fs.existsSync(cfgPath)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { reportsDir?: string };
    return data.reportsDir?.trim() ? path.resolve(projectRoot, data.reportsDir.trim()) : null;
  } catch {
    return null;
  }
}

export function saveReportsDir(projectRoot: string, reportsDir: string): void {
  const cfgPath = path.join(projectRoot, READER_CONFIG_FILE);
  fs.writeFileSync(
    cfgPath,
    JSON.stringify({ reportsDir: path.resolve(reportsDir), updatedAt: new Date().toISOString() }, null, 2),
    'utf-8',
  );
}

export function resolveReportsDir(projectRoot: string, argv: string[] = process.argv): string {
  // 1. CLI --dir <path>
  const dirFlagIdx = argv.findIndex((a) => a === '--dir' || a.startsWith('--dir='));
  if (dirFlagIdx >= 0) {
    const token = argv[dirFlagIdx];
    const raw = token.includes('=') ? token.slice(token.indexOf('=') + 1) : argv[dirFlagIdx + 1];
    if (raw) return path.resolve(projectRoot, raw);
  }
  // 2. Process env
  if (process.env.REPORTS_DIR) {
    return path.resolve(projectRoot, process.env.REPORTS_DIR);
  }
  // 3. UI-persisted .reader-config.json
  const saved = loadSavedReportsDir(projectRoot);
  if (saved) return saved;
  // 4. .env file
  const dot = loadDotEnv(projectRoot);
  if (dot.REPORTS_DIR) {
    return path.resolve(projectRoot, dot.REPORTS_DIR);
  }
  // 5. Default sibling ai-wire/reports
  return path.resolve(projectRoot, '../ai-wire/reports');
}

export function resolvePort(projectRoot: string): number {
  if (process.env.PORT) return Number(process.env.PORT) || 5173;
  const dot = loadDotEnv(projectRoot);
  return Number(dot.PORT) || 5173;
}
