// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import { hasActiveRequests } from "../api";

let reloadPending = false;

function inputFocused(): boolean {
  const active = document.activeElement;
  return active instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
}

function canReload(): boolean {
  if (!reloadPending) return false;
  // Aufnahme-Modus und Login nie unterbrechen.
  if (document.body.classList.contains("capture-mode")) return false;
  if (document.body.classList.contains("logged-out")) return false;
  if (hasActiveRequests()) return false;
  // Beim Tippen nicht neu laden. Im Hintergrund ist der Fokus unkritisch.
  if (document.visibilityState === "visible" && inputFocused()) return false;
  return true;
}

function tryReload(): void {
  if (!canReload()) return;
  reloadPending = false;
  window.location.reload();
}

/** Der Service Worker hat eine neue Version aktiviert; Reload nur zu einem sicheren Zeitpunkt. */
export function markReloadPending(): void {
  reloadPending = true;
  window.setTimeout(tryReload, 800);
}

export function initUpdateWatcher(): void {
  window.setInterval(tryReload, 10_000);
  document.addEventListener("visibilitychange", tryReload);
  document.addEventListener("focusout", () => window.setTimeout(tryReload, 0));
}
