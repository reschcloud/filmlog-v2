// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import "./icons-mdi.css";
import "./style.css";
import "./theme.css";
import { registerSW } from "virtual:pwa-register";
import { setUnauthorizedHandler } from "./api";
import { fetchMe } from "./lib/auth";
import { initTheme } from "./lib/theme";
import { setErrorState, toast } from "./lib/dom";
import {
  checkReachable,
  connectionState,
  EVT_CONNECTION,
  initConnection,
  isManualOffline,
  isNetworkBlocked,
  isOffline,
  setManualOffline,
} from "./lib/connection";
import { EVT_QUEUE, EVT_SYNCED } from "./lib/events";
import { currentRoute, setRerender } from "./lib/nav";
import { failedFrameCount, flushQueue, queueCount, queuedFrameCount, type FlushResult } from "./lib/queue";
import { initUpdateWatcher, markReloadPending } from "./lib/updateWatcher";
import type { ViewContext, ViewFn } from "./lib/view";
import { renderCatalog } from "./views/catalog";
import { renderDashboard } from "./views/dashboard";
import { renderLogin } from "./views/login";
import { renderMore } from "./views/more";
import { renderNewFrame } from "./views/newFrame";
import { renderNewRoll } from "./views/newRoll";
import { renderRecent } from "./views/recent";
import { renderRollDetail } from "./views/rollDetail";
import { renderRolls } from "./views/rolls";
import { renderSearch } from "./views/search";
import { renderSettings } from "./views/settings";
import { renderStats } from "./views/stats";

const routes: Record<string, ViewFn> = {
  start: renderDashboard,
  "neuer-film": renderNewRoll,
  "neue-aufnahme": renderNewFrame,
  filme: renderRolls,
  film: renderRollDetail,
  zuletzt: renderRecent,
  suche: renderSearch,
  stats: renderStats,
  optionen: renderCatalog,
  einstellungen: renderSettings,
  mehr: renderMore,
};

initTheme();
document.title = `Filmlog v${__APP_VERSION__}`;

const app = document.getElementById("app") as HTMLElement;
const bottomNav = document.getElementById("bottomNav") as HTMLElement;
const failedBadge = document.getElementById("failedBadge") as HTMLElement;

const NAV_KEY: Record<string, string> = {
  start: "start",
  "neuer-film": "start",
  filme: "filme",
  film: "filme",
  suche: "suche",
  mehr: "mehr",
  zuletzt: "mehr",
  stats: "mehr",
  optionen: "mehr",
  einstellungen: "mehr",
};
const queueBadge = document.getElementById("queueBadge") as HTMLButtonElement;
const netBadge = document.getElementById("netBadge") as HTMLElement;

let activeView: AbortController | undefined;
let loginShown = false;
let loggedIn = false;

/** keepScroll: Ansicht im Hintergrund auffrischen, ohne den Lesefluss nach oben zu werfen. */
function renderRoute(keepScroll = false): void {
  if (!loggedIn) return;
  const scrollY = keepScroll ? window.scrollY : 0;
  activeView?.abort();
  const { signal } = (activeView = new AbortController());
  const { name, params } = currentRoute();
  const routeName = routes[name] ? name : "start";
  const fn = routes[routeName] ?? routes.start;
  const capture = routeName === "neue-aufnahme";
  bottomNav.hidden = capture;
  document.body.classList.toggle("capture-mode", capture);
  document.body.classList.toggle("nav-visible", !capture);
  const navKey = NAV_KEY[routeName] ?? "mehr";
  bottomNav.querySelectorAll<HTMLAnchorElement>("a").forEach((a) => {
    const active = a.dataset.nav === navKey;
    a.classList.toggle("aktiv", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const el = document.createElement("section");
  el.className = "view";
  app.replaceChildren(el);
  if (!keepScroll) window.scrollTo(0, 0);
  const ctx: ViewContext = { el, params, signal, alive: () => !signal.aborted && el.isConnected };
  Promise.resolve()
    .then(() => fn(ctx))
    .then(() => {
      if (keepScroll && ctx.alive()) requestAnimationFrame(() => window.scrollTo(0, scrollY));
    })
    .catch((e: unknown) => {
      if (ctx.alive()) setErrorState(el, e);
    });
}

function showLogin(): void {
  if (loginShown) return;
  loginShown = true;
  loggedIn = false;
  bottomNav.hidden = true;
  document.body.classList.remove("nav-visible", "capture-mode");
  activeView?.abort();
  document.body.classList.add("logged-out");
  const el = document.createElement("section");
  el.className = "view";
  app.replaceChildren(el);
  renderLogin(el, () => {
    loginShown = false;
    enterApp();
  });
}

function enterApp(): void {
  loggedIn = true;
  loginShown = false;
  document.body.classList.remove("logged-out");
  renderRoute();
  void updateBadge();
  void syncQueue(false);
}

async function updateBadge(): Promise<void> {
  const n = await queuedFrameCount();
  const failed = await failedFrameCount();
  queueBadge.hidden = n === 0;
  queueBadge.textContent = String(n);
  queueBadge.title = `${n} Aufnahme(n) offline gespeichert`;
  queueBadge.setAttribute("aria-label", `${n} Aufnahme(n) offline gespeichert`);
  failedBadge.hidden = failed === 0;
  failedBadge.textContent = String(failed);
  failedBadge.title = `${failed} Aufnahme(n) nicht gesendet – siehe Mehr`;
  failedBadge.setAttribute("aria-label", `${failed} Aufnahme(n) nicht gesendet`);
}

async function syncQueue(announce: boolean): Promise<void> {
  if (!loggedIn) return;
  const n = await queueCount();
  if (n === 0) {
    if (announce) toast("Nichts zu senden.");
    return;
  }
  const res = await flushQueue();
  if (announce && res.sent === 0 && res.dropped.length === 0) {
    const skipped = isManualOffline()
      ? "Offline-Modus – zum Senden oben auf „offline“ tippen."
      : "Offline – wird später gesendet.";
    toast(res.skipped ? skipped : "Senden nicht möglich, später erneut.", "error");
  }
}

function refreshAfterBackgroundChange(): void {
  // Nur die Startseite braucht den neuen Stand. „Zuletzt“ hält nachgeladene Seiten
  // nur in der Ansicht; ein Neuaufbau würde die gelesenen Seiten und die Position verlieren.
  if (currentRoute().name === "start") renderRoute(true);
}

function updateNet(): void {
  const state = connectionState();
  const label = state === "online" ? "online" : state === "unreachable" ? "kein Netz" : "offline";
  const title =
    state === "manual"
      ? "Offline-Modus an – antippen, um wieder zu senden"
      : state === "offline"
        ? "Kein Netz – Aufnahmen werden lokal gespeichert"
        : state === "unreachable"
          ? "Server nicht erreichbar – antippen zum Prüfen"
          : "Online – antippen für Offline-Modus";
  netBadge.classList.toggle("is-manual", state === "manual");
  netBadge.classList.toggle("is-offline", state === "offline" || state === "unreachable");
  // Nur online/manuell ist ein echter Umschalter; sonst zeigt der Tap nur an bzw. prüft.
  if (state === "online" || state === "manual") netBadge.setAttribute("aria-pressed", String(isManualOffline()));
  else netBadge.removeAttribute("aria-pressed");
  netBadge.title = title;
  netBadge.setAttribute("aria-label", title);
  const text = netBadge.querySelector<HTMLElement>(".net-text");
  if (text) text.textContent = label;
}

setRerender((keepScroll) => renderRoute(keepScroll));
setUnauthorizedHandler(showLogin);
window.addEventListener("hashchange", () => renderRoute());

// Auf der Startseite ändert der Logo-Klick den Hash nicht – dann nach oben scrollen.
document.querySelector<HTMLAnchorElement>(".brand")?.addEventListener("click", () => {
  if (location.hash === "#start") window.scrollTo({ top: 0, behavior: "smooth" });
});



window.addEventListener(EVT_QUEUE, () => void updateBadge());
window.addEventListener(EVT_SYNCED, (ev) => {
  const res = (ev as CustomEvent<FlushResult>).detail;
  if (res.sent > 0) {
    toast(`${res.sent} offline gespeicherte Aufnahme${res.sent === 1 ? "" : "n"} gesendet.`, "ok");
  }
  if (res.dropped.length > 0) {
    toast(
      `${res.dropped.length} Aufnahme(n) nicht gesendet: ${res.dropped[0]!.message} – siehe „Mehr“.`,
      "error",
      9000,
    );
  }
  refreshAfterBackgroundChange();
});

queueBadge.addEventListener("click", () => void syncQueue(true));

netBadge.addEventListener("click", () => {
  const state = connectionState();
  if (state === "manual") {
    setManualOffline(false);
    if (isNetworkBlocked()) {
      toast("Offline-Modus aus – weiterhin kein Netz.", "info");
    } else {
      toast("Offline-Modus aus – Senden wird versucht.", "ok");
      void syncQueue(false);
    }
    return;
  }
  if (state === "offline") {
    toast("Kein Netz – Aufnahmen werden lokal gespeichert.", "info");
    return;
  }
  if (state === "unreachable") {
    toast("Verbindung wird geprüft …", "info", 2000);
    void checkReachable().then((ok) => {
      toast(
        ok ? "Server wieder erreichbar." : "Server nicht erreichbar – Aufnahmen werden lokal gespeichert.",
        ok ? "ok" : "error",
      );
    });
    return;
  }
  setManualOffline(true);
  toast("Offline-Modus an – Aufnahmen werden lokal gespeichert. Zum Senden oben wieder antippen.", "info");
});

window.addEventListener(EVT_CONNECTION, () => {
  updateNet();
  if (isOffline()) return;
  void syncQueue(false);
  refreshAfterBackgroundChange();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void syncQueue(false);
});
window.setInterval(() => void syncQueue(false), 60_000);
initConnection();
updateNet();

initUpdateWatcher();
registerSW({ immediate: true, onNeedReload: markReloadPending });

async function boot(): Promise<void> {
  // Ohne Netz wartet fetchMe bis zu 6 s; bis dahin nicht leer starten.
  app.innerHTML = `<p class="empty-state">Wird geladen …</p>`;
  const me = await fetchMe();
  if (me === "unauthorized") {
    showLogin();
  } else {
    // "offline": App trotzdem starten, die Daten kommen dann aus dem lokalen Cache
    enterApp();
  }
}

void boot();
