// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import { api, errMsg } from "../api";
import { logout } from "../lib/auth";
import { checkForUpdateNow, getSystemInfo } from "../lib/updateCheck";
import { cacheClear } from "../lib/cache";
import { formatDateTime } from "../lib/dates";
import { qs, qsa, setErrorState, toast, withBusy } from "../lib/dom";
import { escapeHtml } from "../lib/escape";
import { createPasskey, passkeyProblem } from "../lib/passkey";
import { queueCount } from "../lib/queue";
import { applyTheme, type Theme } from "../lib/theme";
import type { ViewContext } from "../lib/view";
import type { ImportReport, NewToken, PasskeyInfo, TokenInfo, UpdateStatus } from "../types";

function reportHtml(r: ImportReport): string {
  const rows: [string, number][] = [
    ["Filme", r.rolls],
    ["Aufnahmen", r.frames],
    ["Kameras", r.cameras],
    ["Objektive", r.lenses],
    ["Filmstocks", r.film_stocks],
    ["Belichtungszeiten", r.shutter_speeds],
    ["Blenden", r.apertures],
    ["Übersprungene Filme", r.skipped_rolls],
  ];
  return `
    <div class="result-card">
      <span class="stamp">${r.dry_run ? "Probelauf" : "Import fertig"}</span>
      <table class="report-table">
        ${rows.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${v}</td></tr>`).join("")}
      </table>
      ${
        r.warnings.length
          ? `<p class="dashboard-label">Hinweise (${r.warnings.length})</p><ul class="warn-list">${r.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}</ul>`
          : ""
      }
    </div>`;
}

async function copyText(text: string, input?: HTMLInputElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!input) return false;
    input.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

export function renderSettings(ctx: ViewContext): void {
  const { el } = ctx;
  el.innerHTML = `
    <h1 class="view-title">Einstellungen</h1>

    <p class="dashboard-label">Darstellung</p>
    <div class="card">
      <div class="theme-switch" role="group" aria-label="Darstellung">
        <button type="button" class="theme-option" data-theme-value="auto">Auto</button>
        <button type="button" class="theme-option" data-theme-value="dark">Dunkel</button>
        <button type="button" class="theme-option" data-theme-value="light">Hell</button>
      </div>
    </div>

    <p class="dashboard-label">Passkeys</p>
    <div class="card">
      <p class="field-note">Mit einem Passkey meldest du dich per Face ID, Touch ID oder Geräte-PIN an. Das Passwort
        funktioniert weiterhin.</p>
      <div id="passkeyList"><p class="empty-state">Wird geladen …</p></div>
      <p class="field-note" id="passkeyProblem" hidden></p>
      <form id="passkeyForm" class="login-field" method="post" hidden>
        <label for="passkeyName">Name des Passkeys</label>
        <input type="text" id="passkeyName" name="name" placeholder="z. B. iPhone" autocomplete="off" required maxlength="80">
        <label for="passkeyPassword">Passwort bestätigen</label>
        <input type="password" id="passkeyPassword" name="password" autocomplete="current-password" required>
        <button type="submit" class="btn-primary">Passkey anlegen</button>
      </form>
    </div>

    <p class="dashboard-label">API-Tokens (Filmlog-Client)</p>
    <div class="card" id="tokenCard">
      <div id="tokenList"><p class="empty-state">Wird geladen …</p></div>
      <form id="tokenForm" class="inline-form">
        <input type="text" name="name" placeholder="Name, z. B. Laptop" aria-label="Name des neuen Tokens" required maxlength="80">
        <button type="submit" class="btn-primary">Anlegen</button>
      </form>
      <div id="tokenNew"></div>
      <a class="btn-link" href="/client/download/windows" download>Filmlog-Client für Windows herunterladen (inkl. ExifTool)</a>
      <a class="btn-link" href="/client/download" download>Filmlog-Client als Python-Skript (Fallback)</a>
    </div>

    <p class="dashboard-label">Import aus Filmlog v1</p>
    <form class="card" id="importForm">
      <label>db.yaml <input type="file" name="db" accept=".yaml,.yml,text/yaml,text/plain" required></label>
      <label><span>optionen.yaml <span class="field-optional">(optional)</span></span><input type="file" name="optionen" accept=".yaml,.yml,text/yaml,text/plain"></label>
      <p class="field-note">Zuerst Probelauf und Vorschau, danach Import bestätigen.</p>
      <button type="submit" class="btn-primary" id="dryBtn">Probelauf &amp; Vorschau</button>
      <div id="importResult"></div>
    </form>

    <p class="dashboard-label">Export &amp; Backup</p>
    <div class="card">
      <a class="btn-link" href="/api/v2/export.json" download>Export als JSON</a>
      <a class="btn-link" href="/api/v2/backup.sqlite" download>Backup (SQLite)</a>
    </div>

    <p class="dashboard-label">Konto</p>
    <div class="card">
      <p class="field-note">Das Passwort steht in der <code>.env</code> auf dem Server (<code>FILMLOG_ADMIN_PASSWORD</code>)
        und gilt nach einem Neustart des Containers (<code>docker compose up -d</code>).</p>
      <button type="button" class="status-btn status-btn-back" id="logoutBtn">Abmelden</button>
    </div>

    <p class="dashboard-label">Version</p>
    <div class="card">
      <p class="field-note">Filmlog ${__APP_VERSION__} <span id="updateState"></span></p>
      <button type="button" class="status-btn" id="updateCheckBtn">Jetzt auf Updates prüfen</button>
    </div>`;

  // ---- Version / Update (ADR-0039) ----
  const updateState = qs<HTMLElement>(el, "#updateState");
  const showUpdate = (s: UpdateStatus | null | undefined) => {
    if (!s) {
      updateState.textContent = "";
      return;
    }
    if (s.available) {
      updateState.innerHTML = `· <strong>Version ${escapeHtml(s.available.version)} ist verfügbar</strong>.
        Update auf dem Server: <code>${escapeHtml(s.available.command)}</code> ·
        <a href="${escapeHtml(s.available.url)}" target="_blank" rel="noopener noreferrer">Release Notes</a>`;
    } else if (s.checked_at) {
      updateState.textContent = `· aktuell (geprüft ${formatDateTime(s.checked_at)})`;
    } else {
      updateState.textContent = s.auto_check ? "" : "· automatischer Update-Check aus (FILMLOG_UPDATE_CHECK)";
    }
  };
  void getSystemInfo().then((info) => {
    if (ctx.alive()) showUpdate(info?.update);
  });
  const updateCheckBtn = qs<HTMLButtonElement>(el, "#updateCheckBtn");
  updateCheckBtn.onclick = () =>
    void withBusy(updateCheckBtn, async () => {
      try {
        showUpdate(await checkForUpdateNow());
      } catch (e) {
        toast(errMsg(e), "error");
      }
    });

  // ---- Darstellung ----
  const themeButtons = qsa<HTMLButtonElement>(el, ".theme-option");
  const markTheme = () =>
    themeButtons.forEach((b) => {
      const active = b.dataset.themeValue === document.documentElement.dataset.themePref;
      b.classList.toggle("aktiv", active);
      b.setAttribute("aria-pressed", String(active));
    });
  themeButtons.forEach((b) => {
    b.onclick = () => {
      applyTheme(b.dataset.themeValue as Theme);
      markTheme();
    };
  });
  markTheme();

  // ---- Abmelden ----
  const logoutBtn = qs<HTMLButtonElement>(el, "#logoutBtn");
  logoutBtn.onclick = async () => {
    const pending = await queueCount();
    const msg = pending
      ? `${pending} offline gespeicherte Aufnahme(n) sind noch nicht gesendet. Sie bleiben auf diesem Gerät und werden nach erneutem Anmelden gesendet. Trotzdem abmelden?`
      : "Wirklich abmelden?";
    if (!confirm(msg)) return;
    await withBusy(logoutBtn, async () => {
      try {
        await logout();
      } catch (e) {
        toast(errMsg(e), "error");
        cacheClear();
      }
      location.hash = "start";
      location.reload();
    });
  };

  // ---- Passkeys (ADR-0052) ----
  const passkeyList = qs(el, "#passkeyList");
  const passkeyForm = qs<HTMLFormElement>(el, "#passkeyForm");
  const problem = passkeyProblem();
  passkeyForm.hidden = problem !== null;
  const problemNote = qs(el, "#passkeyProblem");
  problemNote.hidden = problem === null;
  problemNote.textContent = problem ?? "";

  async function loadPasskeys(): Promise<void> {
    try {
      const passkeys = await api.get<PasskeyInfo[]>("/auth/passkeys");
      if (!ctx.alive()) return;
      passkeyList.innerHTML = passkeys.length
        ? `<ul class="cat-list">${passkeys
            .map(
              (p) => `
          <li class="cat-row">
            <div class="cat-info">
              <div class="cat-title">${escapeHtml(p.name)}</div>
              <div class="cat-sub">${p.domain === location.hostname ? "" : `Gilt nur für ${escapeHtml(p.domain)} · `}Erstellt ${escapeHtml(formatDateTime(p.created_at))} · Zuletzt benutzt ${p.last_used_at ? escapeHtml(formatDateTime(p.last_used_at)) : "nie"}</div>
            </div>
            <button type="button" class="status-btn status-btn-danger" data-passkey="${p.id}" data-name="${escapeHtml(p.name)}">Löschen</button>
          </li>`,
            )
            .join("")}</ul>`
        : `<p class="empty-state">Noch keine Passkeys.</p>`;
    } catch (e) {
      if (ctx.alive()) setErrorState(passkeyList, e);
    }
  }
  passkeyList.addEventListener("click", async (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>("button[data-passkey]");
    if (!btn) return;
    const question = `Passkey „${btn.dataset.name ?? ""}“ löschen? Andere Geräte, die damit angemeldet sind, werden abgemeldet.`;
    if (!confirm(question)) return;
    await withBusy(btn, async () => {
      try {
        await api.del(`/auth/passkeys/${btn.dataset.passkey}`);
        toast("Passkey gelöscht. Den Eintrag auch im Passwortmanager entfernen.", "ok", 6000);
        await loadPasskeys();
      } catch (e) {
        toast(errMsg(e), "error");
      }
    });
  });
  passkeyForm.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(passkeyForm);
    const name = String(fd.get("name") ?? "").trim();
    if (!name) return;
    await withBusy(qs<HTMLButtonElement>(passkeyForm, "[type=submit]"), async () => {
      try {
        await createPasskey(name, String(fd.get("password") ?? ""));
        passkeyForm.reset();
        toast("Passkey angelegt.", "ok");
        await loadPasskeys();
      } catch (e) {
        toast(errMsg(e), "error");
      }
    });
  };
  void loadPasskeys();

  // ---- Tokens ----
  const tokenList = qs(el, "#tokenList");
  const tokenForm = qs<HTMLFormElement>(el, "#tokenForm");
  const tokenNew = qs(el, "#tokenNew");

  async function loadTokens(): Promise<void> {
    try {
      const tokens = await api.get<TokenInfo[]>("/api/v2/tokens");
      if (!ctx.alive()) return;
      tokenList.innerHTML = tokens.length
        ? `<ul class="cat-list">${tokens
            .map(
              (t) => `
          <li class="cat-row">
            <div class="cat-info">
              <div class="cat-title">${escapeHtml(t.name)}</div>
              <div class="cat-sub">Erstellt ${escapeHtml(formatDateTime(t.created_at))} · Zuletzt benutzt ${t.last_used_at ? escapeHtml(formatDateTime(t.last_used_at)) : "nie"}</div>
            </div>
            <button type="button" class="status-btn status-btn-danger" data-revoke="${t.id}" data-name="${escapeHtml(t.name)}">Widerrufen</button>
          </li>`,
            )
            .join("")}</ul>`
        : `<p class="empty-state">Noch keine Tokens.</p>`;
    } catch (e) {
      if (ctx.alive()) setErrorState(tokenList, e);
    }
  }
  tokenList.addEventListener("click", async (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>("button[data-revoke]");
    if (!btn) return;
    if (!confirm(`Token „${btn.dataset.name ?? ""}“ widerrufen? Der Client kann dann nicht mehr zugreifen.`)) return;
    await withBusy(btn, async () => {
      try {
        await api.del(`/api/v2/tokens/${btn.dataset.revoke}`);
        toast("Token widerrufen.", "ok");
        await loadTokens();
      } catch (e) {
        toast(errMsg(e), "error");
      }
    });
  });
  tokenForm.onsubmit = async (ev) => {
    ev.preventDefault();
    const name = String(new FormData(tokenForm).get("name") ?? "").trim();
    if (!name) return;
    await withBusy(qs<HTMLButtonElement>(tokenForm, "[type=submit]"), async () => {
      try {
        const t = await api.post<NewToken>("/api/v2/tokens", { name });
        tokenForm.reset();
        tokenNew.innerHTML = `
          <div class="result-card">
            <span class="stamp">Token</span>
            <p class="field-note">Dieser Token wird nur jetzt angezeigt. Bitte kopieren und sicher aufbewahren.</p>
            <div class="inline-form">
              <input type="text" id="tokenValue" readonly value="${escapeHtml(t.token)}">
              <button type="button" class="btn-primary" id="tokenCopy">Kopieren</button>
            </div>
          </div>`;
        const input = qs<HTMLInputElement>(tokenNew, "#tokenValue");
        input.select();
        qs<HTMLButtonElement>(tokenNew, "#tokenCopy").onclick = async () => {
          toast((await copyText(t.token, input)) ? "Kopiert." : "Kopieren nicht möglich – bitte manuell markieren.", "info");
        };
        await loadTokens();
      } catch (e) {
        toast(errMsg(e), "error");
      }
    });
  };
  void loadTokens();

  // ---- Import ----
  const importForm = qs<HTMLFormElement>(el, "#importForm");
  const importResult = qs(el, "#importResult");
  const dryBtn = qs<HTMLButtonElement>(el, "#dryBtn");

  interface ImportFiles {
    db: File;
    optionen?: File;
  }
  let importSeq = 0;
  // Genau die Dateien des Probelaufs für den echten Import wiederverwenden.
  let pendingFiles: ImportFiles | null = null;

  function readFiles(): ImportFiles | null {
    const src = new FormData(importForm);
    const db = src.get("db");
    if (!(db instanceof File) || db.size === 0) return null;
    const opt = src.get("optionen");
    return { db, optionen: opt instanceof File && opt.size > 0 ? opt : undefined };
  }

  function buildForm(files: ImportFiles, dry: boolean): FormData {
    const fd = new FormData();
    fd.append("db", files.db);
    if (files.optionen) fd.append("optionen", files.optionen);
    fd.append("dry_run", dry ? "true" : "false");
    return fd;
  }

  qsa<HTMLInputElement>(importForm, "input[type=file]").forEach((i) =>
    i.addEventListener("change", () => {
      // Eine geänderte Auswahl macht die Vorschau und die Momentaufnahme ungültig.
      importSeq += 1;
      pendingFiles = null;
      importResult.innerHTML = "";
    }),
  );

  importForm.onsubmit = async (ev) => {
    ev.preventDefault();
    const files = readFiles();
    if (!files) {
      toast("Bitte db.yaml auswählen.", "error");
      return;
    }
    const seq = ++importSeq;
    pendingFiles = null;
    await withBusy(dryBtn, async () => {
      try {
        const report = await api.postForm<ImportReport>("/api/v2/import/v1", buildForm(files, true), { timeoutMs: 120000 });
        if (seq !== importSeq || !ctx.alive()) return;
        pendingFiles = files;
        importResult.innerHTML = `${reportHtml(report)}<button type="button" class="btn-primary btn-danger" id="doImport">Jetzt importieren</button>`;
        const go = qs<HTMLButtonElement>(importResult, "#doImport");
        go.onclick = async () => {
          if (!confirm("Daten jetzt wirklich importieren?")) return;
          const snapshot = pendingFiles;
          if (!snapshot) {
            toast("Die Dateiauswahl hat sich geändert – bitte Probelauf wiederholen.", "error");
            return;
          }
          await withBusy([go, dryBtn], async () => {
            try {
              const done = await api.postForm<ImportReport>("/api/v2/import/v1", buildForm(snapshot, false), { timeoutMs: 180000 });
              pendingFiles = null;
              cacheClear();
              importResult.innerHTML = reportHtml(done);
              toast("Import abgeschlossen.", "ok");
            } catch (e) {
              toast(errMsg(e), "error");
            }
          });
        };
      } catch (e) {
        if (seq !== importSeq || !ctx.alive()) return;
        importResult.innerHTML = "";
        toast(errMsg(e), "error");
      }
    });
  };
}
