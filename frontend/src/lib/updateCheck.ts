import { cacheGet, cacheSet } from "./cache";
import { isOffline } from "./connection";

export interface UpdateInfo {
  version: string;
  url: string;
}

const CACHE_KEY = "update-latest";
const DISMISS_KEY = "filmlog.update.dismissed";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 5000;
const RELEASE_API = "https://api.github.com/repos/reschcloud/filmlog-v2/releases/latest";
const RELEASES_URL = "https://github.com/reschcloud/filmlog-v2/releases";

function parseVersion(version: string): number[] {
  return String(version ?? "")
    .replace(/^v/i, "")
    .split(/[.+-]/)
    .map((part) => parseInt(part, 10))
    .filter((n) => Number.isFinite(n));
}

export function isNewerVersion(latest: string, current: string): boolean {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

function dismissedVersion(): string {
  try {
    return localStorage.getItem(DISMISS_KEY) ?? "";
  } catch {
    return "";
  }
}

export function dismissUpdate(version: string): void {
  try {
    localStorage.setItem(DISMISS_KEY, version);
  } catch {
    /* localStorage gesperrt: Hinweis erscheint beim nächsten Öffnen erneut. */
  }
}

async function fetchLatest(): Promise<UpdateInfo | null> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(RELEASE_API, {
      cache: "no-store",
      signal: ctrl.signal,
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { tag_name?: unknown; html_url?: unknown };
    const version = String(data.tag_name ?? "").replace(/^v/i, "").trim();
    if (!version || parseVersion(version).length === 0) return null;
    const url =
      typeof data.html_url === "string" && data.html_url.startsWith("https://github.com/")
        ? data.html_url
        : RELEASES_URL;
    return { version, url };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Liefert nur dann etwas, wenn eine neuere Version bekannt und nicht weggeklickt ist. */
export async function getAvailableUpdate(): Promise<UpdateInfo | null> {
  const cached = cacheGet<UpdateInfo>(CACHE_KEY);
  const cachedInfo =
    cached && typeof cached.data?.version === "string" && typeof cached.data?.url === "string"
      ? cached.data
      : null;
  const fresh = cachedInfo !== null && cached !== null && Date.now() - cached.t < CACHE_TTL_MS;
  let info = fresh ? cachedInfo : null;

  if (!info && !isOffline()) {
    info = await fetchLatest();
    if (info) cacheSet(CACHE_KEY, info);
  }
  // Bei fehlendem Netz den letzten bekannten Stand verwenden.
  if (!info && cachedInfo) info = cachedInfo;

  if (!info || !isNewerVersion(info.version, __APP_VERSION__)) return null;
  if (dismissedVersion() === info.version) return null;
  return info;
}
