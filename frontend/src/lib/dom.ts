// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import { errMsg } from "../api";
import { escapeHtml } from "./escape";
import { iconElement } from "./icons";

export function qs<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Element nicht gefunden: ${selector}`);
  return el;
}

export function qsa<T extends Element = HTMLElement>(root: ParentNode, selector: string): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}

/** key: Ein vorhandener Toast mit gleichem Schlüssel wird ersetzt statt gestapelt. */
export function toast(
  message: string,
  kind: "info" | "error" | "ok" = "info",
  ms = 3500,
  action?: ToastAction,
  key?: string,
): void {
  const host = document.getElementById("toasts");
  if (!host) return;
  if (key) host.querySelectorAll<HTMLElement>(".toast").forEach((t) => t.dataset.key === key && t.remove());

  const el = document.createElement("div");
  el.className = `toast toast-${kind}`;
  if (key) el.dataset.key = key;
  const text = document.createElement("span");
  text.textContent = message;
  el.appendChild(text);

  let dismissed = false;
  let timer: number | undefined;
  let timerStartedAt = 0;
  let remainingMs = kind === "error" ? Math.max(ms, 6000) : ms;

  const pauseTimer = (): void => {
    if (timer === undefined) return;
    window.clearTimeout(timer);
    timer = undefined;
    remainingMs = Math.max(0, remainingMs - (Date.now() - timerStartedAt));
  };

  const dismiss = (direction: 1 | -1 = 1): void => {
    if (dismissed) return;
    dismissed = true;
    pauseTimer();
    el.classList.remove("is-dragging");
    el.classList.add("toast-out");
    el.style.transform = `translateX(${direction * 110}%)`;
    el.style.opacity = "0";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => el.remove(), reduce ? 0 : 220);
  };

  const startTimer = (delay: number): void => {
    if (dismissed) return;
    remainingMs = Math.max(0, delay);
    timerStartedAt = Date.now();
    timer = window.setTimeout(() => dismiss(), remainingMs);
  };

  if (action) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "toast-action";
    btn.textContent = action.label;
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        await action.onClick();
      } finally {
        dismiss();
      }
    };
    el.appendChild(btn);
  }

  const close = document.createElement("button");
  close.type = "button";
  close.className = "toast-close";
  close.setAttribute("aria-label", "Schließen");
  close.title = "Schließen";
  close.append(iconElement("close"));
  close.addEventListener("click", () => dismiss());
  el.appendChild(close);

  host.appendChild(el);
  startTimer(remainingMs);

  // Horizontal wischen: nach links oder rechts ausblenden. Vertikal bleibt scrollbar.
  let pointerId: number | null = null;
  let startX = 0;
  let startY = 0;
  let dx = 0;
  let dragging = false;

  const resetDrag = (animate: boolean): void => {
    el.classList.remove("is-dragging");
    if (animate) {
      el.style.transition = "transform .18s ease, opacity .18s ease";
      el.style.transform = "";
      el.style.opacity = "";
      window.setTimeout(() => {
        if (!dragging && !dismissed) el.style.transition = "";
      }, 200);
    } else {
      el.style.transition = "";
      el.style.transform = "";
      el.style.opacity = "";
    }
  };

  el.addEventListener("pointerdown", (ev) => {
    if (dismissed || pointerId !== null) return;
    if ((ev.target as HTMLElement).closest("button,a")) return;
    pointerId = ev.pointerId;
    startX = ev.clientX;
    startY = ev.clientY;
    dx = 0;
    dragging = false;
    el.style.transition = "";
    pauseTimer();
  });

  el.addEventListener("pointermove", (ev) => {
    if (ev.pointerId !== pointerId) return;
    const mx = ev.clientX - startX;
    const my = ev.clientY - startY;
    if (!dragging) {
      if (Math.abs(mx) < 10 || Math.abs(mx) <= Math.abs(my)) return;
      dragging = true;
      el.classList.add("is-dragging");
      try {
        el.setPointerCapture(ev.pointerId);
      } catch {
        /* Pointer ist schon weg (z. B. bei synthetischen Events) */
      }
    }
    ev.preventDefault();
    dx = mx;
    const width = el.offsetWidth || 1;
    el.style.transform = `translateX(${dx}px)`;
    el.style.opacity = String(Math.max(0.35, 1 - Math.abs(dx) / width));
  });

  const finishDrag = (ev: PointerEvent): void => {
    if (ev.pointerId !== pointerId) return;
    pointerId = null;
    if (dragging) {
      dragging = false;
      const width = el.offsetWidth || 1;
      const threshold = Math.max(60, Math.min(120, width * 0.3));
      if (Math.abs(dx) >= threshold) {
        dismiss(dx >= 0 ? 1 : -1);
        return;
      }
      resetDrag(true);
    } else {
      resetDrag(false);
    }
    // Nach einem Tap oder abgebrochenen Wischen wieder ausblenden.
    startTimer(Math.max(remainingMs, 1500));
  };

  el.addEventListener("pointerup", finishDrag);
  el.addEventListener("pointercancel", finishDrag);
}

/** Fehlermeldung oben in einen Container setzen (ersetzt vorherige). */
export function showError(container: HTMLElement, message: string): void {
  container.querySelectorAll(":scope > .error-msg.inline-error").forEach((e) => e.remove());
  const p = document.createElement("p");
  p.className = "error-msg inline-error";
  p.textContent = message;
  container.prepend(p);
  p.scrollIntoView({ block: "nearest", behavior: "smooth" });
  window.setTimeout(() => p.remove(), 8000);
}

const loadingStates = new WeakMap<HTMLElement, { token: number }>();
let loadingToken = 0;

/**
 * Ersetzt den Inhalt durch einen Ladehinweis, reserviert aber die bisherige Höhe.
 * Sonst bricht die Seite ein und der Browser klemmt die Scrollposition nach oben.
 * Der Rückgabewert gibt die Höhe wieder frei – nach dem Zeichnen der neuen Daten aufrufen.
 * Bei überlappenden Ladevorgängen darf nur der jüngste die Höhe freigeben.
 */
export function setLoading(el: HTMLElement, text = "Wird geladen …"): () => void {
  if (!loadingStates.has(el)) {
    const height = el.offsetHeight;
    if (height <= 0) {
      el.innerHTML = `<p class="empty-state">${escapeHtml(text)}</p>`;
      return () => undefined;
    }
    el.style.minHeight = `${height}px`;
  }
  const token = ++loadingToken;
  loadingStates.set(el, { token });
  el.innerHTML = `<p class="empty-state">${escapeHtml(text)}</p>`;
  return () => {
    if (loadingStates.get(el)?.token !== token) return;
    loadingStates.delete(el);
    el.style.minHeight = "";
  };
}

export function setErrorState(el: HTMLElement, e: unknown): void {
  el.innerHTML = `<p class="error-msg">${escapeHtml(errMsg(e))}</p>`;
}

type Btn = HTMLButtonElement | HTMLInputElement;

/** Buttons während eines Requests sperren (verhindert Mehrfach-Submits). */
export async function withBusy<T>(buttons: Btn | Btn[], fn: () => Promise<T>): Promise<T> {
  const list = Array.isArray(buttons) ? buttons : [buttons];
  list.forEach((b) => (b.disabled = true));
  try {
    return await fn();
  } finally {
    list.forEach((b) => (b.disabled = false));
  }
}

export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number): (...args: A) => void {
  let t: number | undefined;
  return (...args: A) => {
    window.clearTimeout(t);
    t = window.setTimeout(() => fn(...args), ms);
  };
}

export function optionsHtml(
  items: { value: string | number; label: string }[],
  selected?: string | number | null,
  blankLabel?: string,
): string {
  const blank = blankLabel !== undefined ? `<option value="">${escapeHtml(blankLabel)}</option>` : "";
  return (
    blank +
    items
      .map((i) => {
        const sel = selected !== null && selected !== undefined && String(selected) === String(i.value);
        return `<option value="${escapeHtml(i.value)}"${sel ? " selected" : ""}>${escapeHtml(i.label)}</option>`;
      })
      .join("")
  );
}
