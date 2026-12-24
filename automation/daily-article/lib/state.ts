import fs from 'node:fs';
import path from 'node:path';

export interface HistoryEntry {
  date: string;
  query: string;
  normalized: string;
  slug: string;
  status: 'pr_open' | 'published';
  url?: string;
  branch?: string;
  commit?: string;
}

export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

export function readJsonFile<T>(file: string, fallback: T): T {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonAtomic(file: string, value: unknown): void {
  ensureDir(path.dirname(file));
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, file);
}

export function queuePath(stateDir: string): string {
  return path.join(stateDir, 'queue.json');
}

export function historyPath(stateDir: string): string {
  return path.join(stateDir, 'history.json');
}

export function readHistory(stateDir: string): HistoryEntry[] {
  const value = readJsonFile<HistoryEntry[]>(historyPath(stateDir), []);
  return Array.isArray(value) ? value : [];
}

export function appendHistory(stateDir: string, entry: HistoryEntry): void {
  const entries = readHistory(stateDir);
  entries.push(entry);
  writeJsonAtomic(historyPath(stateDir), entries);
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function acquireLock(stateDir: string): () => void {
  ensureDir(stateDir);
  const lockFile = path.join(stateDir, '.lock');
  if (fs.existsSync(lockFile)) {
    const stat = fs.statSync(lockFile);
    const pid = Number(fs.readFileSync(lockFile, 'utf8').trim());
    const stale = !Number.isFinite(pid) || !isProcessAlive(pid) || Date.now() - stat.mtimeMs > 6 * 3_600_000;
    if (!stale) {
      throw new Error(`Rotina já em execução pelo pid ${pid} (${lockFile})`);
    }
    fs.rmSync(lockFile, { force: true });
  }

  const fd = fs.openSync(lockFile, 'wx', 0o600);
  fs.writeFileSync(fd, String(process.pid));
  fs.closeSync(fd);

  return () => {
    try {
      fs.rmSync(lockFile, { force: true });
    } catch {
      // ignore cleanup failure
    }
  };
}
