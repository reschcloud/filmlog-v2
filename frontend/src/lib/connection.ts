// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import { emit } from "./events";

export const EVT_CONNECTION = "filmlog:connection";

/** online = erreichbar, offline = kein Netz, manual = vom Nutzer abgeschaltet, unreachable = Netz da, Server nicht. */
export type ConnectionState = "online" | "offline" | "manual" | "unreachable";

const STORAGE_KEY = "filmlog.offline";
const PROBE_TIMEOUT_MS = 4000;
const PROBE_RETRY_MS = 30_000;

let manual = readManual();
let reachable: boolean | null = null;
let probing: Promise<boolean> | null = null;
let probeCtrl: AbortController | null = null;
let probeGeneration = 0;
let retryTimer: number | undefined;
let initialized = false;

function readManual(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeManual(on: boolean): void {
  try {
    if (on) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* localStorage gesperrt: Modus gilt dann nur für diese Sitzung. */
  }
}

function browserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function isManualOffline(): boolean {
  return manual;
}

/**
 * Für Entscheidungen, die auch bei wackligem Netz sicher sein müssen
 * (z. B. eine Aufnahme sofort in die Queue legen).
 */
export function isOffline(): boolean {
  return manual || browserOffline() || reachable === false;
}

/** Nur wenn wirklich kein Paket rausgehen soll: manuell oder hart offline. */
export function isNetworkBlocked(): boolean {
  return manual || browserOffline();
}

export function connectionState(): ConnectionState {
  if (manual) return "manual";
  if (browserOffline()) return "offline";
  if (reachable === false) return "unreachable";
  return "online";
}

function announce(): void {
  emit(EVT_CONNECTION, connectionState());
}

function clearRetry(): void {
  if (retryTimer !== undefined) {
    window.clearTimeout(retryTimer);
    retryTimer = undefined;
  }
}

function scheduleRetry(): void {
  if (retryTimer !== undefined || manual || browserOffline()) return;
  retryTimer = window.setTimeout(() => {
    retryTimer = undefined;
    if (document.visibilityState === "visible") void checkReachable();
  }, PROBE_RETRY_MS);
}

function setReachable(ok: boolean): void {
  if (reachable === ok) {
    if (!ok) scheduleRetry();
    return;
  }
  reachable = ok;
  if (ok) clearRetry();
  else scheduleRetry();
  announce();
}

/** Ein erfolgreicher Request beweist, dass der Server erreichbar ist. */
export function markReachable(): void {
  if (manual || browserOffline()) return;
  // Ein laufender Check ist damit überholt und darf nicht widersprechen.
  cancelProbe();
  setReachable(true);
}

/** Ein Netzwerkfehler ist ein Hinweis, aber kein harter Offline-Modus. */
export function markUnreachable(): void {
  if (manual || browserOffline()) return;
  cancelProbe();
  setReachable(false);
}

function cancelProbe(): void {
  probeGeneration += 1;
  probeCtrl?.abort();
  probeCtrl = null;
  probing = null;
}

function startProbe(): Promise<boolean> {
  if (isNetworkBlocked()) return Promise.resolve(false);
  if (probing) return probing;
  const generation = ++probeGeneration;
  probing = (async () => {
    const ctrl = new AbortController();
    probeCtrl = ctrl;
    const timer = window.setTimeout(() => ctrl.abort(), PROBE_TIMEOUT_MS);
    let ok = false;
    try {
      const res = await fetch("/healthz", {
        cache: "no-store",
        signal: ctrl.signal,
        headers: { Accept: "application/json" },
      });
      // Jede Antwort beweist, dass Netz und Server da sind. Nur Gateway-Fehler
      // bedeuten, dass Requests aktuell nicht sinnvoll durchkommen.
      ok = res.status !== 502 && res.status !== 503 && res.status !== 504;
    } catch {
      ok = false;
    } finally {
      window.clearTimeout(timer);
    }
    // Ein abgebrochener/überholter Check darf den neuen Zustand nicht überschreiben.
    if (generation === probeGeneration) setReachable(ok);
    return ok;
  })().finally(() => {
    if (generation === probeGeneration) {
      probing = null;
      probeCtrl = null;
    }
  });
  return probing;
}

function restartProbe(): void {
  cancelProbe();
  void startProbe();
}

/**
 * Leichter Erreichbarkeitscheck über /healthz. `navigator.onLine` sagt nur,
 * dass ein Netzwerkinterface da ist – nicht, dass der Server antwortet.
 */
export function checkReachable(): Promise<boolean> {
  return startProbe();
}

export function setManualOffline(on: boolean): void {
  if (manual === on) return;
  manual = on;
  writeManual(on);
  if (on) {
    cancelProbe();
    clearRetry();
  } else {
    reachable = null;
    restartProbe();
  }
  announce();
}

/** Einmalig aufrufen: verbindet Browser-Ereignisse, andere Tabs und den ersten Check. */
export function initConnection(): void {
  if (initialized) return;
  initialized = true;

  window.addEventListener("online", () => {
    reachable = null;
    restartProbe();
    announce();
  });
  window.addEventListener("offline", () => {
    cancelProbe();
    reachable = null;
    clearRetry();
    announce();
  });
  // Manueller Modus gilt pro Gerät, aber alle Tabs sollen ihn sofort sehen.
  window.addEventListener("storage", (ev) => {
    if (ev.key !== STORAGE_KEY && ev.key !== null) return;
    const next = readManual();
    if (next === manual) return;
    manual = next;
    if (manual) {
      cancelProbe();
      clearRetry();
    } else {
      reachable = null;
      restartProbe();
    }
    announce();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !manual) void checkReachable();
  });

  if (!manual) void checkReachable();
}
