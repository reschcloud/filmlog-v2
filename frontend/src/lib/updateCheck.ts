// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2
//
// Update hint (ADR-0039): the server asks GitHub once a day; the browser only asks the server.
import { api } from "../api";
import type { SystemInfo, UpdateRelease, UpdateStatus } from "../types";
import { isOffline } from "./connection";

const DISMISS_KEY = "filmlog.update.dismissed";

let systemCache: Promise<SystemInfo | null> | null = null;

/** Server-Infos (Version, Update, Karten); einmal pro Seitenaufruf, offline null. */
export function getSystemInfo(refresh = false): Promise<SystemInfo | null> {
  if (refresh || !systemCache) {
    systemCache = isOffline()
      ? Promise.resolve(null)
      : api.get<SystemInfo>("/api/v2/system", { timeoutMs: 6000 }).catch(() => null);
  }
  return systemCache;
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

/** Liefert nur dann etwas, wenn eine neuere Version bekannt und nicht weggeklickt ist. */
export async function getAvailableUpdate(): Promise<UpdateRelease | null> {
  const info = await getSystemInfo();
  const release = info?.update.available ?? null;
  if (!release || dismissedVersion() === release.version) return null;
  return release;
}

/** „Jetzt prüfen“ in den Einstellungen; zeigt einen weggeklickten Hinweis wieder an. */
export async function checkForUpdateNow(): Promise<UpdateStatus> {
  const status = await api.post<UpdateStatus>("/api/v2/system/update-check");
  systemCache = null;
  try {
    localStorage.removeItem(DISMISS_KEY);
  } catch {
    /* egal */
  }
  return status;
}
