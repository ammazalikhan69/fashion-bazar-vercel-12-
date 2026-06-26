import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Resolve the project root relative to THIS file's location so it stays correct
// regardless of what process.cwd() returns inside Vercel's Lambda container.
// __filename equivalent in ESM:
const __filename = fileURLToPath(import.meta.url);
// server/lib/ → server/ → project root
const PROJECT_ROOT = path.resolve(path.dirname(__filename), "..", "..");

// Fallback to process.cwd() if the path above resolves outside the expected
// structure (e.g. after esbuild inlining that changes import.meta.url).
function resolveProjectRoot(): string {
  const metaRoot = PROJECT_ROOT;
  const cwdRoot = process.cwd();

  // Prefer the import.meta.url-derived root if it looks like the project root
  // (i.e. it contains a server/data directory or a package.json).
  const metaDataDir = path.join(metaRoot, "server", "data");
  const cwdDataDir = path.join(cwdRoot, "server", "data");

  if (fs.existsSync(metaDataDir)) {
    return metaRoot;
  }
  if (fs.existsSync(cwdDataDir)) {
    return cwdRoot;
  }

  // Last resort: walk up from __filename to find the directory containing
  // "server/data".
  let dir = path.dirname(__filename);
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, "server", "data"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  console.warn("[storage] could not auto-detect project root; falling back to process.cwd():", cwdRoot);
  return cwdRoot;
}

export const DATA_DIR = path.join(resolveProjectRoot(), "server", "data");

// Vercel filesystem is read-only except /tmp; use /tmp/uploads there
export const UPLOADS_DIR = process.env.VERCEL
  ? "/tmp/uploads"
  : path.join(resolveProjectRoot(), "uploads");

console.log("[storage] DATA_DIR:", DATA_DIR);
console.log("[storage] UPLOADS_DIR:", UPLOADS_DIR);

// In-memory store seeded from JSON files.
// On Vercel: reads work (files bundled via includeFiles), writes are in-memory only.
// In local dev: reads + writes persist to disk.
const memoryStore = new Map<string, unknown>();

function seed(filename: string): void {
  if (memoryStore.has(filename)) return;
  try {
    const filepath = path.join(DATA_DIR, filename);
    if (fs.existsSync(filepath)) {
      const raw = fs.readFileSync(filepath, "utf-8");
      memoryStore.set(filename, JSON.parse(raw));
      console.log("[storage] seeded from disk:", filename);
      return;
    } else {
      console.warn("[storage] file not found on disk:", filepath);
    }
  } catch (err) {
    console.error("[storage] error reading", filename, err);
  }
  // Default empty value
  const isEmpty = ["products", "categories", "reviews"].some((k) => filename.includes(k));
  memoryStore.set(filename, isEmpty ? [] : {});
}

export function readJson<T>(filename: string): T {
  seed(filename);
  return memoryStore.get(filename) as T;
}

export function writeJson<T>(filename: string, data: T): void {
  memoryStore.set(filename, data);
  try {
    const filepath = path.join(DATA_DIR, filename);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2), "utf-8");
  } catch {
    // Silently ignore on Vercel's read-only filesystem — in-memory write above is enough.
  }
}

export function ensureDirs(): void {
  const dirs = [
    UPLOADS_DIR,
    path.join(UPLOADS_DIR, "products"),
    path.join(UPLOADS_DIR, "categories"),
    path.join(UPLOADS_DIR, "banners"),
    path.join(UPLOADS_DIR, "reviews"),
  ];
  for (const dir of dirs) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch { /* ignore */ }
  }
}
