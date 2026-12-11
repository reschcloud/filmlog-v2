// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import { errMsg } from "../api";
import { qs, withBusy, toast } from "../lib/dom";
import { escapeHtml } from "../lib/escape";
import { discardFailed, flushQueue, listFailed, retryFailed } from "../lib/queue";
import { dismissUpdate, getAvailableUpdate } from "../lib/updateCheck";
import type { ViewContext } from "../lib/view";
import { icon } from "../lib/icons";

async function showUpdateHint(ctx: ViewContext, host: HTMLElement): Promise<void> {
  const info = await getAvailableUpdate();
  if (!info || !ctx.alive()) return;
  host.innerHTML = `
    <div class="update-hint">
      <div class="update-hint-body">
        <div class="update-hint-title">Filmlog ${escapeHtml(info.version)} ist verfügbar</div>
        <div class="update-hint-text">Du nutzt ${escapeHtml(__APP_VERSION__)}. Update auf dem Server: <code>${escapeHtml(info.command)}</code> · <a href="${escapeHtml(info.url)}" target="_blank" rel="noopener noreferrer">Release Notes</a></div>
      </div>
      <button type="button" class="update-hint-close" aria-label="Update-Hinweis ausblenden" title="Ausblenden">${icon("close")}</button>
    </div>`;
  host.querySelector<HTMLButtonElement>(".update-hint-close")?.addEventListener("click", () => {
    dismissUpdate(info.version);
    host.replaceChildren();
  });
}

export async function renderMore(ctx: ViewContext): Promise<void> {
  const failed = await listFailed();
  if (!ctx.alive()) return;
  const failedCount = failed.reduce((n, i) => n + (i.payload.count ?? 1), 0);

  ctx.el.innerHTML = `
    <h1 class="view-title">Mehr</h1>
    <div id="updateHint"></div>
    ${
      failed.length
        ? `<p class="dashboard-label">Nicht gesendet (${failedCount})</p>
           <div class="failed-list">
             ${failed
               .map(
                 (i) => `<div class="failed-item">
                   <div class="failed-info">
                     <div class="cat-title">${escapeHtml(i.label)}</div>
                     <div class="failed-meta">Film #${i.roll_number} · ${i.payload.count ?? 1} Aufnahme(n)</div>
                     <div class="failed-error">${escapeHtml(i.message)}</div>
                   </div>
                   <div class="failed-actions">
                     <button type="button" class="status-btn" data-retry="${escapeHtml(i.client_id)}">Erneut senden</button>
                     <button type="button" class="status-btn status-btn-danger" data-discard="${escapeHtml(i.client_id)}">Verwerfen</button>
                   </div>
                 </div>`,
               )
               .join("")}
           </div>`
        : ""
    }
    <p class="dashboard-label">Seiten</p>
    <div class="more-list">
      <a class="more-item" href="#neuer-film">Neuer Film</a>
      <a class="more-item" href="#zuletzt">Zuletzt eingetragen</a>
      <a class="more-item" href="#stats">Stats</a>
      <a class="more-item" href="#optionen">Auswahllisten</a>
      <a class="more-item" href="#einstellungen">Einstellungen</a>
      <a class="more-item" href="/licenses.html">Lizenzen</a>
    </div>`;

  void showUpdateHint(ctx, qs<HTMLElement>(ctx.el, "#updateHint")).catch(() => undefined);

  ctx.el.querySelectorAll<HTMLButtonElement>("button[data-retry]").forEach((btn) => {
    btn.onclick = () =>
      void withBusy(btn, async () => {
        try {
          await retryFailed(btn.dataset.retry ?? "");
          const res = await flushQueue();
          // Erfolg meldet bereits EVT_SYNCED in main.ts – hier nur der Sonderfall.
          if (res.sent === 0 && res.remaining > 0) toast("Weiterhin offline – später erneut versuchen.", "error");
          await renderMore(ctx);
        } catch (e) {
          toast(errMsg(e), "error");
        }
      });
  });

  ctx.el.querySelectorAll<HTMLButtonElement>("button[data-discard]").forEach((btn) => {
    btn.onclick = () =>
      void withBusy(btn, async () => {
        if (!confirm("Diese nicht gesendete Aufnahme endgültig verwerfen?")) return;
        try {
          await discardFailed(btn.dataset.discard ?? "");
          toast("Aufnahme verworfen.", "ok");
          await renderMore(ctx);
        } catch (e) {
          toast(errMsg(e), "error");
        }
      });
  });
}