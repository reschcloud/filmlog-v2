// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import { api, errMsg, isOfflineError } from "../api";
import { isOffline } from "../lib/connection";
import { cachedFrameSuggestion, getCatalog, getDashboard, getFrameSuggestion } from "../lib/data";
import { nowIsoLocal, nowTimeStr, todayStr } from "../lib/dates";
import { clearDraft, loadDraft, saveDraft } from "../lib/draft";
import { debounce, optionsHtml, qs, qsa, toast, withBusy, type ToastAction } from "../lib/dom";
import { escapeHtml } from "../lib/escape";
import { uuid } from "../lib/ids";
import { currentRoute, navigate } from "../lib/nav";
import { enqueue, flushQueue, queueCount, queuedFramesByRoll, removeQueued } from "../lib/queue";
import { captureSummaryChips, filmWithTypeHtml, pinIconHtml } from "../lib/ui";
import type { ViewContext } from "../lib/view";
import type { Catalog, CreateFramePayload, Dashboard, Frame, FrameSuggestion, PlaceSuggestion } from "../types";
import { icon } from "../lib/icons";

const ALL_LENSES = "__all__";
const DRAFT_KEY = "filmlog:draft:newFrame";
const SAVE_TOAST = "frame-save";
/** Liegt ein lokaler Stand vor, wartet die Aufnahme nur kurz auf den Server (Funkloch im Feld). */
const CAPTURE_TIMEOUT_MS = 3000;

function refreshFrameList(): void {
  const { name } = currentRoute();
  // Leseposition halten: Das Verwerfen einer Offline-Aufnahme soll nicht nach oben springen.
  if (name === "start" || name === "zuletzt") navigate(name, true);
}

/** Blenden einheitlich mit kleinem f: "F/8", "f8", "8" -> "f/8". */
function normalizeAperture(value: string | null | undefined): string {
  if (!value) return "";
  const t = value.trim();
  const m = t.match(/^f\s*\/?\s*(.+)$/i);
  if (m) return `f/${m[1]}`;
  if (/^1:/.test(t)) return `f/${t.slice(2)}`;
  if (/^\d/.test(t)) return `f/${t}`;
  return t;
}

interface FrameDraft {
  roll: string;
  motif: string;
  lens: string;
  flash: boolean;
  shutter: string;
  aperture: string;
  place: string;
  date: string;
  time: string;
  count: string;
}

export async function renderNewFrame(ctx: ViewContext): Promise<void> {
  const { el, signal } = ctx;
  el.innerHTML = `<p class="empty-state">Wird geladen …</p>`;

  let dash: Dashboard;
  let catalog: Catalog;
  let stale = false;
  try {
    const [d, c] = await Promise.all([getDashboard(CAPTURE_TIMEOUT_MS), getCatalog(CAPTURE_TIMEOUT_MS)]);
    dash = d.data;
    catalog = c.data;
    stale = d.stale || c.stale;
  } catch (e) {
    if (ctx.alive()) {
      el.innerHTML = `<h1 class="view-title">Neue Aufnahme</h1>
        <p class="error-msg">${escapeHtml(errMsg(e))}</p>
        <p class="empty-state"><a class="text-link" href="#start">Zurück zu Start</a></p>`;
    }
    return;
  }
  if (!ctx.alive()) return;

  // Der Film steht über die Adresse fest (Einstieg immer filmbezogen, ADR-0021/0031).
  const wanted = ctx.params[0];
  let roll = wanted ? dash.open_rolls.find((r) => String(r.number) === wanted) : undefined;
  if (!roll && dash.open_rolls.length === 1) roll = dash.open_rolls[0];

  if (!roll) {
    el.innerHTML = `
      <h1 class="view-title">Neue Aufnahme</h1>
      ${
        wanted
          ? `<p class="empty-state">Film #${escapeHtml(wanted)} ist nicht offen. <a class="text-link" href="#filme">Zu den Filmen</a></p>`
          : dash.open_rolls.length
            ? `<p class="view-hint">Welcher Film?</p>
               <div class="dashboard-grid">${dash.open_rolls
                 .map(
                   (r) => `<a class="dashboard-card" href="#neue-aufnahme/${r.number}">
                     <div class="dashboard-info">
                       <div class="dashboard-kamera">${escapeHtml(r.camera.name)}</div>
                       <div class="dashboard-film">${filmWithTypeHtml(r.film_stock.name, r.film_stock.type)}</div>
                     </div>
                     <div class="dashboard-right">
                       <div class="dashboard-count">${r.frame_count}${r.capacity ? `<span class="dashboard-max">/${r.capacity}</span>` : ""}</div>
                     </div>
                   </a>`,
                 )
                 .join("")}</div>`
            : `<p class="empty-state">Kein offener Film – bitte zuerst einen <a class="text-link" href="#neuer-film">neuen Film anlegen</a>.</p>`
      }
      <p class="empty-state"><a class="text-link" href="#start">Zurück zu Start</a></p>`;
    return;
  }

  const rollTarget = roll;
  const queued = await queuedFramesByRoll();
  if (!ctx.alive()) return;

  el.innerHTML = `
    ${stale ? `<p class="offline-note">Offline – gespeicherte Auswahllisten. Aufnahmen werden lokal gespeichert und später gesendet.</p>` : ""}
    <h1 class="view-title">Neue Aufnahme</h1>
    <p class="capture-roll">${escapeHtml(rollTarget.camera.name)} · ${filmWithTypeHtml(rollTarget.film_stock.name, rollTarget.film_stock.type)} · #${rollTarget.number}</p>
    <form id="frameForm" class="card frame-form" autocomplete="off">
      <div class="motif-field">
        <label>Motivbeschreibung
          <div class="motiv-row">
            <input type="text" name="motif" id="motifInput" placeholder="z. B. Teich" enterkeyhint="done" autocomplete="off">
            <button type="button" class="now-btn" id="motifClear" title="Motivbeschreibung leeren" aria-label="Motivbeschreibung leeren">Leeren</button>
          </div>
        </label>
        <!-- Außerhalb des <label>: Klicks auf die Vorschläge dürfen das Textfeld nicht fokussieren. -->
        <div class="suggest-list" id="motifSuggest" hidden></div>
      </div>
      <!-- Zeile behält immer ihre Höhe: Ein- und Ausblenden darf das Formular nicht verschieben. -->
      <div class="chip-row chip-scroll motif-recent is-empty" id="motifRecent" aria-hidden="true"></div>

      <details class="frame-details" id="frameDetails">
        <summary id="detailsSummary">Details</summary>
        <div class="frame-details-body">
          <div class="field-row field-row-pair">
            <label>Belichtungszeit
              <select name="shutter" id="shutterSel"></select>
            </label>
            <label>Blende
              <select name="aperture" id="apertureSel"></select>
            </label>
          </div>

          <div class="field-row field-row-objektiv">
            <label>Objektiv
              <select name="lens" id="lensSel"></select>
            </label>
            <div class="blitz-feld">
              <label class="blitz-toggle">
                <input type="checkbox" name="flash" id="flashChk">
                Blitz
              </label>
            </div>
          </div>

          <label>Ort
            <input type="text" name="place" id="placeInput" placeholder="Ort (optional)" enterkeyhint="done" autocomplete="off">
            <!-- Eine Zeile fester Höhe: erst GPS-Status, dann Ortsvorschläge. -->
            <span class="chip-row chip-scroll place-chips" id="placeChips"><span class="field-note">GPS wird ermittelt …</span></span>
          </label>

          <div class="field-row">
            <label>Datum
              <input type="date" name="date" id="dateInput">
            </label>
            <label>Uhrzeit
              <div class="uhrzeit-row">
                <input type="time" name="time" id="timeInput">
                <button type="button" class="now-btn" id="nowBtn" title="Aktuelles Datum &amp; Uhrzeit setzen">Jetzt</button>
              </div>
            </label>
          </div>
        </div>
      </details>

      <div class="save-bar">
        <div class="save-bar-inner">
          <div class="save-bar-main">
            <div class="anzahl-stepper">
              <button type="button" class="anzahl-btn" id="countMinus" aria-label="Weniger" title="Weniger">${icon("minus")}</button>
              <input type="number" name="count" id="countInput" min="1" max="50" step="1" value="1" inputmode="numeric" aria-label="Anzahl Aufnahmen">
              <button type="button" class="anzahl-btn" id="countPlus" aria-label="Mehr" title="Mehr">${icon("plus")}</button>
            </div>
            <span class="save-pos" id="posNote" aria-live="polite"></span>
          </div>
          <button type="submit" class="btn-primary" id="saveBtn">Aufnahme speichern</button>
        </div>
      </div>
    </form>`;

  const form = qs<HTMLFormElement>(el, "#frameForm");
  const motif = qs<HTMLInputElement>(el, "#motifInput");
  const motifSuggest = qs(el, "#motifSuggest");
  const motifRecent = qs(el, "#motifRecent");
  const lensSel = qs<HTMLSelectElement>(el, "#lensSel");
  const flashChk = qs<HTMLInputElement>(el, "#flashChk");
  const shutterSel = qs<HTMLSelectElement>(el, "#shutterSel");
  const apertureSel = qs<HTMLSelectElement>(el, "#apertureSel");
  const placeInput = qs<HTMLInputElement>(el, "#placeInput");
  const placeChips = qs(el, "#placeChips");
  const dateInput = qs<HTMLInputElement>(el, "#dateInput");
  const timeInput = qs<HTMLInputElement>(el, "#timeInput");
  const countInput = qs<HTMLInputElement>(el, "#countInput");
  const posNote = qs(el, "#posNote");
  const frameDetails = qs<HTMLDetailsElement>(el, "#frameDetails");
  const detailsSummary = qs(el, "#detailsSummary");
  const submits = qsa<HTMLButtonElement>(form, "button[type=submit]");
  let lat: number | null = null;
  let lon: number | null = null;
  let gpsFailed = false;

  const updateDetailsSummary = () => {
    // Eingeklappt nur die gesetzten Werte (ADR-0044); „Details“ erscheint nur, wenn es nichts zu
    // zeigen gibt, und im aufgeklappten Zustand als Überschrift der Felder.
    const lens = lensSel.value && lensSel.value !== ALL_LENSES ? (lensSel.selectedOptions[0]?.textContent ?? "") : "";
    const chips = captureSummaryChips({
      shutter: shutterSel.value,
      aperture: apertureSel.value,
      lens,
      place: placeInput.value,
      lat,
      lon,
      gpsFailed,
    });
    detailsSummary.classList.toggle("has-values", !!chips);
    detailsSummary.innerHTML = `<span class="details-label">Details</span><span class="details-values">${chips}</span>`;
  };

  const updateRollMeta = () => {
    const n = rollTarget.frame_count + (queued.get(rollTarget.number) ?? 0);
    const count = Math.min(50, Math.max(1, parseInt(countInput.value, 10) || 1));
    const first = n + 1;
    const last = n + count;
    const cap = rollTarget.capacity ?? 0;
    const full = !!cap && n >= cap;
    // Feste Breite neben dem Zähler: Ein „voll“-Hinweis ändert die Höhe der Leiste nicht.
    posNote.classList.toggle("is-full", full);
    posNote.title = full ? "Film voll – weitere Aufnahmen zählen als Bonus." : "";
    posNote.innerHTML = `<span class="save-pos-num">${count === 1 ? `Nr. ${first}` : `Nr. ${first}–${last}`}</span><span class="save-pos-sub">${
      full ? "Bonus" : cap ? `von ${cap}` : ""
    }</span>`;
  };

  const savedDraft = loadDraft<FrameDraft>(DRAFT_KEY);
  const draft = savedDraft && savedDraft.roll === String(rollTarget.number) ? savedDraft : null;
  if (savedDraft && !draft) clearDraft(DRAFT_KEY);
  updateRollMeta();

  // ---- Datum / Uhrzeit ----
  let dtTouched = false;
  const setNow = () => {
    dateInput.value = todayStr();
    timeInput.value = nowTimeStr();
    updateDetailsSummary();
  };
  setNow();
  if (draft?.date) {
    dateInput.value = draft.date;
    dtTouched = true;
  }
  if (draft?.time) {
    timeInput.value = draft.time;
    dtTouched = true;
  }
  updateDetailsSummary();
  dateInput.addEventListener("input", () => (dtTouched = true));
  timeInput.addEventListener("input", () => (dtTouched = true));
  qs(el, "#nowBtn").onclick = () => {
    setNow();
    dtTouched = false;
  };
  const onVisible = () => {
    if (document.visibilityState === "visible" && !dtTouched) setNow();
  };
  document.addEventListener("visibilitychange", onVisible, { signal });

  // ---- Anzahl ----
  const saveBtn = qs<HTMLButtonElement>(el, "#saveBtn");
  let lastSubmit = 0;
  // Solange die Motivvorschläge offen sind, darf der erste Tap nicht im Blur verloren gehen.
  saveBtn.addEventListener("pointerdown", (ev) => {
    if (motifSuggest.hidden) return;
    ev.preventDefault();
    motifSuggest.hidden = true;
    form.requestSubmit();
  });
  const updateSaveLabel = () => {
    const n = Math.min(50, Math.max(1, parseInt(countInput.value, 10) || 1));
    saveBtn.textContent = n === 1 ? "Aufnahme speichern" : `${n} Aufnahmen speichern`;
    updateRollMeta();
  };
  const stepCount = (delta: number) => {
    countInput.value = String(Math.min(50, Math.max(1, (parseInt(countInput.value, 10) || 1) + delta)));
    updateSaveLabel();
  };
  qs(el, "#countMinus").onclick = () => stepCount(-1);
  qs(el, "#countPlus").onclick = () => stepCount(1);
  countInput.addEventListener("input", updateSaveLabel);
  updateSaveLabel();
  if (draft?.count) {
    const n = parseInt(draft.count, 10);
    if (Number.isFinite(n)) {
      countInput.value = String(Math.min(50, Math.max(1, n)));
      updateSaveLabel();
    }
  }

  // ---- Auswahllisten ----
  const lensesActive = catalog.lenses.filter((l) => !l.archived);
  let sugg: FrameSuggestion | null = null;
  let showAllLenses = false;
  let lensTouched = false;
  let shutterTouched = false;
  let apertureTouched = false;

  function withCurrent(labels: string[], current: string | null | undefined): string[] {
    return current && !labels.includes(current) ? [...labels, current] : labels;
  }

  function fillLenses(selected: number | null): void {
    const restrictedIds = sugg?.lens_ids ?? [];
    const restricted = restrictedIds.length > 0 && !showAllLenses;
    const list = restricted
      ? restrictedIds.flatMap((id) => {
          const l = catalog.lenses.find((x) => x.id === id);
          return l ? [l] : [];
        })
      : lensesActive;
    const items = list.map((l) => ({ value: l.id, label: l.name }));
    let html = optionsHtml(items, selected, "– kein Objektiv –");
    if (restricted) html += `<option value="${ALL_LENSES}">Andere anzeigen …</option>`;
    lensSel.innerHTML = html;
  }
  lensSel.onchange = () => {
    lensTouched = true;
    if (lensSel.value === ALL_LENSES) {
      showAllLenses = true;
      fillLenses(null);
    }
  };
  shutterSel.onchange = () => (shutterTouched = true);
  apertureSel.onchange = () => (apertureTouched = true);

  function fillSelect(sel: HTMLSelectElement, labels: string[], selected: string | null | undefined): void {
    sel.innerHTML = optionsHtml(
      withCurrent(labels, selected).map((l) => ({ value: l, label: l })),
      selected ?? "",
      "keine",
    );
  }
  const shutterLabels = catalog.shutter_speeds.map((s) => s.label);
  const apertureLabels = catalog.apertures.map((a) => normalizeAperture(a.label));

  let lastMotifs: string[] = [];

  function updateMotifRecent(): void {
    const typed = motif.value.trim();
    const motifs = lastMotifs.filter((m) => m.trim() && m !== typed);
    // Nur sichtbar/unsichtbar schalten, nie entfernen – sonst springt alles darunter.
    const empty = !!typed || !motifs.length;
    motifRecent.classList.toggle("is-empty", empty);
    motifRecent.setAttribute("aria-hidden", String(empty));
    const html = motifs
      .map((m) => `<button type="button" class="chip" tabindex="${empty ? -1 : 0}" data-motif="${escapeHtml(m)}">${escapeHtml(m)}</button>`)
      .join("");
    if (motifRecent.innerHTML !== html) {
      motifRecent.innerHTML = html;
      motifRecent.scrollLeft = 0;
    }
  }

  // Zuerst der lokale Stand (sofort, ohne Netz), dann der frische vom Server. Die *Touched-Flags
  // schützen Eingaben, die der Nutzer dazwischen gemacht hat.
  async function applySuggestion(roll: number): Promise<void> {
    const cached = cachedFrameSuggestion(roll);
    if (cached) fillFromSuggestion(cached);
    let s: FrameSuggestion | null = null;
    try {
      s = (await getFrameSuggestion(roll)).data;
    } catch {
      s = cached;
    }
    if (!ctx.alive()) return;
    // Unverändert: nicht erneut befüllen (ein offener iOS-Picker würde sonst geschlossen).
    if (cached && JSON.stringify(s) === JSON.stringify(cached)) return;
    fillFromSuggestion(s);
  }

  function fillFromSuggestion(s: FrameSuggestion | null): void {
    sugg = s;
    showAllLenses = false;
    let lensId: number | null = s?.lens_id ?? null;
    const restricted = s?.lens_ids ?? [];
    if (lensId !== null && restricted.length && !restricted.includes(lensId)) showAllLenses = true;
    if (lensId === null && restricted.length) lensId = restricted[0] ?? null;
    if (!lensTouched) fillLenses(lensId);
    if (!shutterTouched) fillSelect(shutterSel, shutterLabels, s?.shutter ?? null);
    if (!apertureTouched) fillSelect(apertureSel, apertureLabels, normalizeAperture(s?.aperture) || null);
    const recent = (s?.motifs ?? []).filter((m) => m && m.trim());
    // Die letzten 5 Motive aller Kameras (serverseitig begrenzt); der Film spielt dabei keine Rolle.
    lastMotifs = recent.length ? recent.slice(0, 5) : s?.motif ? [s.motif] : [];
    updateMotifRecent();
    updateDetailsSummary();
  }

  fillLenses(null);
  fillSelect(shutterSel, shutterLabels, null);
  fillSelect(apertureSel, apertureLabels, null);
  if (draft) {
    if (draft.lens) lensSel.value = draft.lens;
    if (draft.shutter) shutterSel.value = draft.shutter;
    if (draft.aperture) fillSelect(apertureSel, apertureLabels, normalizeAperture(draft.aperture));
    motif.value = draft.motif;
    flashChk.checked = draft.flash;
    placeInput.value = draft.place;
    lensTouched = true;
    shutterTouched = true;
    apertureTouched = true;
  }
  updateDetailsSummary();
  void applySuggestion(rollTarget.number);

  // ---- Motiv ----
  // Auf Touch-Geräten öffnet focus() die Tastatur und verdeckt das Formular. Nach einer
  // fertigen Auswahl wird sie dort geschlossen, am Desktop bleibt der Fokus im Feld.
  const touch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const settleMotif = () => {
    if (touch) motif.blur();
    else motif.focus();
  };
  qs(el, "#motifClear").onclick = () => {
    motif.value = "";
    motifSuggest.hidden = true;
    updateMotifRecent();
    motif.focus();
  };
  let motifSeq = 0;
  const loadMotifs = debounce(async () => {
    const q = motif.value.trim();
    if (q.length < 2) {
      motifSuggest.hidden = true;
      return;
    }
    const my = ++motifSeq;
    try {
      const list = await api.get<string[]>(`/api/v2/suggestions/motifs?q=${encodeURIComponent(q)}`, { timeoutMs: 5000 });
      if (my !== motifSeq || !ctx.alive()) return;
      const shown = list.filter((m) => m !== motif.value);
      motifSuggest.innerHTML = shown
        .map((m) => `<button type="button" class="suggest-item" data-m="${escapeHtml(m)}">${escapeHtml(m)}</button>`)
        .join("");
      motifSuggest.hidden = shown.length === 0;
      fitSuggest();
    } catch {
      motifSuggest.hidden = true;
    }
  }, 250);
  motif.addEventListener("input", () => {
    updateMotifRecent();
    loadMotifs();
  });
  // Motive sind einzeilig: Eingabe/„Fertig“ schließt die Tastatur statt umzubrechen.
  motif.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || ev.shiftKey || ev.isComposing) return;
    ev.preventDefault();
    motifSuggest.hidden = true;
    motif.blur();
  });
  // Kurze Schonfrist für den Tap: Ein langsamer Finger (Handschuh) darf die Liste nicht vorher entfernen.
  let suggestHideTimer = 0;
  motif.addEventListener("blur", () => {
    window.clearTimeout(suggestHideTimer);
    suggestHideTimer = window.setTimeout(() => (motifSuggest.hidden = true), 150);
  });
  motifSuggest.addEventListener("pointerdown", () => window.clearTimeout(suggestHideTimer));
  // Auswahl bei "click" statt "pointerdown": Die Liste bleibt bis zum Klick sichtbar, dadurch landet
  // der Klick auf dem Button und nicht (Ghost-Klick) auf dem dahinterliegenden Formularfeld. preventDefault
  // unterbindet zudem, dass das umgebende <label> das Textfeld fokussiert (iOS-Tastatur geht sonst auf).
  motifSuggest.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>(".suggest-item");
    if (!btn) return;
    window.clearTimeout(suggestHideTimer);
    ev.preventDefault();
    motif.value = btn.dataset.m ?? "";
    motifSuggest.hidden = true;
    updateMotifRecent();
    settleMotif();
  });
  motifRecent.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>(".chip");
    if (!btn) return;
    ev.preventDefault();
    motif.value = btn.dataset.motif ?? "";
    updateMotifRecent();
    settleMotif();
  });

  // ---- Ort / GPS ----
  let autoPlace = "";
  const setPlace = (text: string, auto: boolean) => {
    placeInput.value = text;
    autoPlace = auto ? text : "";
    updateDetailsSummary();
  };
  placeInput.addEventListener("input", () => (autoPlace = ""));
  // Return schließt nur die Tastatur – sonst würde das Formular die Aufnahme speichern.
  placeInput.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || ev.isComposing) return;
    ev.preventDefault();
    placeInput.blur();
  });
  const setGpsNote = (html: string) => {
    placeChips.innerHTML = `<span class="field-note">${html}</span>`;
  };

  async function loadPlaces(): Promise<void> {
    if (lat === null || lon === null) return;
    try {
      const places = await api.get<PlaceSuggestion[]>(`/api/v2/suggestions/places?lat=${lat}&lon=${lon}`, { timeoutMs: 5000 });
      if (!ctx.alive() || !places.length) return;
      placeChips.innerHTML = places
        .map(
          (p) =>
            `<button type="button" class="chip" data-place="${escapeHtml(p.location_text)}">${escapeHtml(p.location_text)} <small>${Math.round(p.distance_m)} m</small></button>`,
        )
        .join("");
      const first = places[0];
      if (first && first.distance_m <= 50 && (!placeInput.value || placeInput.value === autoPlace)) {
        setPlace(first.location_text, true);
      }
    } catch {
      // Kein Ortsname gefunden: Der Pin im Details-Text zeigt die vorhandene Position.
    }
  }
  placeChips.addEventListener("click", (ev) => {
    const chip = (ev.target as HTMLElement).closest<HTMLButtonElement>(".chip");
    if (!chip) return;
    // preventDefault: verhindert, dass das umgebende <label> das Ortsfeld fokussiert (iOS-Tastatur/Scroll).
    ev.preventDefault();
    setPlace(chip.dataset.place ?? "", false);
  });

  if ("geolocation" in navigator) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!ctx.alive()) return;
        lat = pos.coords.latitude;
        lon = pos.coords.longitude;
        gpsFailed = false;
        setGpsNote(`<span class="gps-ok">${pinIconHtml()}<span>Standort gefunden</span></span>`);
        updateDetailsSummary();
        void loadPlaces();
      },
      () => {
        if (!ctx.alive()) return;
        gpsFailed = true;
        setGpsNote("Kein GPS – Ort bitte eintippen.");
        updateDetailsSummary();
      },
      { timeout: 8000, maximumAge: 60_000 },
    );
  } else {
    gpsFailed = true;
    setGpsNote("Kein GPS – Ort bitte eintippen.");
    updateDetailsSummary();
  }

  // ---- Speichern ----
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const roll = rollTarget.number;
    // Fehler als Toast: Eine Meldung im Formular würde die Speicherleiste verschieben (ADR-0031).
    if (!dateInput.value || !timeInput.value) {
      frameDetails.open = true;
      dateInput.scrollIntoView({ block: "nearest" });
      return toast("Bitte Datum und Uhrzeit angeben.", "error");
    }
    const now = Date.now();
    if (now - lastSubmit < 500) return;
    lastSubmit = now;
    const count = Math.min(50, Math.max(1, parseInt(countInput.value, 10) || 1));
    const submittedAt = nowIsoLocal();
    const payload: CreateFramePayload = {
      client_id: uuid(),
      count,
      date: dateInput.value,
      time: timeInput.value,
      flash: flashChk.checked,
    };
    const m = motif.value.trim();
    if (m) payload.motif = m;
    const place = placeInput.value.trim();
    if (place) payload.location_text = place;
    if (lat !== null && lon !== null) {
      payload.lat = lat;
      payload.lon = lon;
    }
    const lensId = parseInt(lensSel.value, 10);
    if (Number.isFinite(lensId)) payload.lens_id = lensId;
    if (shutterSel.value) payload.shutter = shutterSel.value;
    if (apertureSel.value) payload.aperture = apertureSel.value;
    const label = m || `${rollTarget.camera.name} #${roll}`;
    const finishSave = (message: string, action?: ToastAction) => {
      if (!ctx.alive()) return;
      if (document.activeElement instanceof HTMLElement && form.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      clearDraft(DRAFT_KEY);
      // Erst die Aufnahme-Klassen lösen: Sonst entsteht der Toast noch mit Tastatur-Versatz und springt.
      document.documentElement.style.removeProperty("--keyboard-offset");
      document.body.classList.remove("capture-mode");
      document.body.classList.add("nav-visible");
      toast(message, "ok", action ? 9000 : 5000, action, SAVE_TOAST);
      navigate("start");
    };

    const saveOffline = async () => {
      payload.recorded_at = submittedAt;
      await enqueue(payload, roll, label);
      const clientId = payload.client_id;
      finishSave(
        `${count === 1 ? "Aufnahme" : `${count} Aufnahmen`} offline gespeichert – wird später gesendet.`,
        clientId
          ? {
              label: "Rückgängig",
              onClick: async () => {
                try {
                  const removed = await removeQueued(clientId);
                  refreshFrameList();
                  toast(
                    removed ? "Offline-Aufnahme verworfen." : "Die Aufnahme wurde bereits gesendet.",
                    removed ? "ok" : "info",
                    3500,
                    undefined,
                    SAVE_TOAST,
                  );
                } catch (e) {
                  toast(errMsg(e), "error");
                }
              },
            }
          : undefined,
      );
    };

    await withBusy(submits, async () => {
      try {
        if (isOffline()) return await saveOffline();
        if ((await queueCount()) > 0) await flushQueue().catch(() => undefined);
        const frames = await api.post<Frame[]>(`/api/v2/rolls/${roll}/frames`, payload, { timeoutMs: 15000 });
        const first = frames[0];
        const last = frames[frames.length - 1];
        const where =
          first && last ? (first.position === last.position ? ` (Nr. ${first.position})` : ` (Nr. ${first.position}–${last.position})`) : "";
        finishSave(
          `${count === 1 ? "Aufnahme" : `${count} Aufnahmen`} gespeichert${where}.`,
          frames.length
            ? {
                label: "Rückgängig",
                onClick: async () => {
                  try {
                    const ordered = [...frames].sort((a, b) => b.position - a.position);
                    for (const f of ordered) await api.del(`/api/v2/frames/${f.id}`);
                    refreshFrameList();
                    toast("Rückgängig gemacht.", "ok", 3500, undefined, SAVE_TOAST);
                  } catch (e) {
                    toast(errMsg(e), "error");
                  }
                },
              }
            : undefined,
        );
      } catch (e) {
        if (isOfflineError(e)) {
          try {
            await saveOffline();
          } catch (qe) {
            toast(`Speichern nicht möglich: ${errMsg(qe)}`, "error");
          }
        } else {
          toast(errMsg(e), "error");
        }
      }
    });
  };

  const draftData = (): FrameDraft => ({
    roll: String(rollTarget.number),
    motif: motif.value,
    lens: lensSel.value,
    flash: flashChk.checked,
    shutter: shutterSel.value,
    aperture: apertureSel.value,
    place: placeInput.value,
    date: dateInput.value,
    time: timeInput.value,
    count: countInput.value,
  });
  const persistDraft = () => {
    saveDraft(DRAFT_KEY, draftData());
    updateDetailsSummary();
  };
  form.addEventListener("input", persistDraft);
  form.addEventListener("change", persistDraft);

  // Vorschlagsliste endet vor dem unteren Rand (bzw. der Tastatur) und schneidet keine halbe Zeile an.
  const motifField = qs(el, ".motif-field");
  function fitSuggest(): void {
    if (motifSuggest.hidden) return;
    const listTop = motifField.getBoundingClientRect().bottom;
    const space = window.innerHeight - listTop - 12;
    const rows = Math.max(2, Math.min(3, Math.floor(space / 40)));
    motifSuggest.style.maxHeight = `${rows * 40}px`;
  }
  let suggestRaf = 0;
  window.addEventListener(
    "scroll",
    () => {
      if (suggestRaf) return;
      suggestRaf = requestAnimationFrame(() => {
        suggestRaf = 0;
        fitSuggest();
      });
    },
    { passive: true, signal },
  );

  // Auf iOS liegt eine fixe Leiste sonst hinter der Tastatur. Pro Frame höchstens einmal und nur bei
  // echter Änderung setzen; die Leiste wird per transform verschoben (kein Layout, weniger Ruckeln).
  const vv = window.visualViewport;
  let lastOffset = -1;
  let raf = 0;
  const applyKeyboardOffset = () => {
    raf = 0;
    const offset = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
    if (offset === lastOffset) return;
    lastOffset = offset;
    document.documentElement.style.setProperty("--keyboard-offset", `${offset}px`);
    fitSuggest();
  };
  function updateKeyboardOffset(): void {
    if (!raf) raf = requestAnimationFrame(applyKeyboardOffset);
  }
  vv?.addEventListener("resize", updateKeyboardOffset, { signal });
  vv?.addEventListener("scroll", updateKeyboardOffset, { signal });
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(raf);
    cancelAnimationFrame(suggestRaf);
    window.clearTimeout(suggestHideTimer);
    document.documentElement.style.removeProperty("--keyboard-offset");
  }, { once: true });
  applyKeyboardOffset();
}
