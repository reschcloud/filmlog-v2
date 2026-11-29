import { api, errMsg, isOfflineError } from "../api";
import { cachedFrameSuggestion, getCatalog, getDashboard, getFrameSuggestion } from "../lib/data";
import { formatDate, nowIsoLocal, nowTimeStr, todayStr } from "../lib/dates";
import { clearDraft, loadDraft, saveDraft } from "../lib/draft";
import { debounce, optionsHtml, qs, qsa, toast, withBusy, type ToastAction } from "../lib/dom";
import { escapeHtml } from "../lib/escape";
import { uuid } from "../lib/ids";
import { enqueue, flushQueue, queueCount, queuedFramesByRoll, removeQueued } from "../lib/queue";
import { locationHtml, pinIconHtml } from "../lib/ui";
import type { ViewContext } from "../lib/view";
import type { Catalog, CreateFramePayload, Dashboard, Frame, FrameSuggestion, PlaceSuggestion } from "../types";

const ALL_LENSES = "__all__";
const DRAFT_KEY = "filmlog:draft:newFrame";
const SAVE_TOAST = "frame-save";
/** Liegt ein lokaler Stand vor, wartet die Aufnahme nur kurz auf den Server (Funkloch im Feld). */
const CAPTURE_TIMEOUT_MS = 3000;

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
  const { el } = ctx;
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
    if (ctx.alive()) el.innerHTML = `<p class="error-msg">${escapeHtml(errMsg(e))}</p>`;
    return;
  }
  if (!ctx.alive()) return;

  if (!dash.open_rolls.length) {
    el.innerHTML = `
      <h1 class="view-title">Neue Aufnahme</h1>
      <p class="empty-state">Kein offener Film – bitte zuerst einen <a class="text-link" href="#neuer-film">neuen Film anlegen</a>.</p>`;
    return;
  }

  const queued = await queuedFramesByRoll();
  if (!ctx.alive()) return;

  el.innerHTML = `
    ${stale ? `<p class="offline-note">Offline – gespeicherte Auswahllisten. Aufnahmen werden lokal gespeichert und später gesendet.</p>` : ""}
    <form id="frameForm" class="card frame-form" autocomplete="off">
      <label>Kamera / Film
        <select name="roll" id="rollSel" required>
          ${dash.open_rolls
            .map((r) => {
              const n = r.frame_count + (queued.get(r.number) ?? 0);
              const full = r.capacity && n >= r.capacity;
              return `<option value="${r.number}">#${r.number} · ${escapeHtml(r.film_stock.name)}${full ? " · voll" : ""}</option>`;
            })
            .join("")}
        </select>
      </label>

      <div class="motif-field">
        <label>Motivbeschreibung
          <div class="motiv-row">
            <textarea name="motif" id="motifInput" rows="1" placeholder="z. B. Teich" enterkeyhint="done"></textarea>
            <button type="button" class="now-btn" id="motifClear" title="Motivbeschreibung leeren" aria-label="Motivbeschreibung leeren">Leeren</button>
          </div>
        </label>
        <!-- Außerhalb des <label>: Klicks auf die Vorschläge dürfen das Textfeld nicht fokussieren. -->
        <div class="suggest-list" id="motifSuggest" hidden></div>
      </div>
      <!-- Zeile behält immer ihre Höhe: Ein- und Ausblenden darf das Formular nicht verschieben. -->
      <div class="chip-row chip-scroll motif-recent is-empty" id="motifRecent" aria-hidden="true"></div>

      <button type="button" class="capture-when" id="whenBtn" aria-controls="frameDetails">
        <span id="whenText"></span>
        <span class="capture-when-edit">ändern</span>
      </button>

      <details class="frame-details" id="frameDetails">
        <summary id="detailsSummary">Details</summary>
        <div class="frame-details-body">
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

          <div class="field-row field-row-pair">
            <label>Belichtungszeit
              <select name="shutter" id="shutterSel"></select>
            </label>
            <label>Blende
              <select name="aperture" id="apertureSel"></select>
            </label>
          </div>

          <label>Ort
            <input type="text" name="place" id="placeInput" placeholder="wird per GPS ermittelt, bei Bedarf anpassen">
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
              <button type="button" class="anzahl-btn" id="countMinus" aria-label="Weniger">−</button>
              <input type="number" name="count" id="countInput" min="1" max="50" step="1" value="1" inputmode="numeric" aria-label="Anzahl Aufnahmen">
              <button type="button" class="anzahl-btn" id="countPlus" aria-label="Mehr">+</button>
            </div>
            <span class="save-pos" id="posNote" aria-live="polite"></span>
          </div>
          <button type="submit" class="btn-primary" id="saveBtn">Aufnahme speichern</button>
        </div>
      </div>
    </form>`;

  const form = qs<HTMLFormElement>(el, "#frameForm");
  const rollSel = qs<HTMLSelectElement>(el, "#rollSel");
  const motif = qs<HTMLTextAreaElement>(el, "#motifInput");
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
  const whenText = qs(el, "#whenText");
  const frameDetails = qs<HTMLDetailsElement>(el, "#frameDetails");
  const detailsSummary = qs(el, "#detailsSummary");
  const submits = qsa<HTMLButtonElement>(form, "button[type=submit]");
  let lat: number | null = null;
  let lon: number | null = null;

  const updateWhen = () => {
    whenText.textContent =
      dateInput.value && timeInput.value
        ? `${formatDate(dateInput.value)} · ${timeInput.value}`
        : "Datum/Uhrzeit fehlen";
  };
  const updateDetailsSummary = () => {
    const parts: string[] = [];
    if (lensSel.value) parts.push(escapeHtml(lensSel.selectedOptions[0]?.textContent ?? "Objektiv"));
    if (shutterSel.value) parts.push(escapeHtml(shutterSel.value));
    if (apertureSel.value) parts.push(escapeHtml(apertureSel.value));
    if (flashChk.checked) parts.push("Blitz");
    const place = locationHtml(placeInput.value, lat, lon);
    if (place) parts.push(place);
    // Die Zusammenfassung steht nur im zugeklappten Zustand (CSS) und ist auf zwei Zeilen begrenzt.
    detailsSummary.innerHTML = `<span>Details</span>${parts.length ? `<span class="details-sum">${parts.join(" · ")}</span>` : ""}`;
  };

  const rollCounts = new Map<number, number>();
  for (const r of dash.open_rolls) rollCounts.set(r.number, r.frame_count + (queued.get(r.number) ?? 0));
  const selectedRoll = () => dash.open_rolls.find((r) => r.number === Number(rollSel.value));
  const currentCount = () => rollCounts.get(Number(rollSel.value)) ?? 0;
  const updateRollMeta = () => {
    const r = selectedRoll();
    const n = currentCount();
    const cap = r?.capacity ?? 0;
    const full = !!cap && n >= cap;
    // Feste Breite neben dem Zähler: Ein „voll“-Hinweis ändert die Höhe der Leiste nicht.
    posNote.classList.toggle("is-full", full);
    posNote.title = full ? "Film voll – weitere Aufnahmen zählen als Bonus." : "";
    posNote.innerHTML = `<span class="save-pos-num">Nr. ${n + 1}</span><span class="save-pos-sub">${
      full ? "Bonus" : cap ? `von ${cap}` : ""
    }</span>`;
    const opt = rollSel.selectedOptions[0];
    if (opt && r) {
      opt.textContent = `#${r.number} · ${r.film_stock.name}${full ? " · voll" : ""}`;
    }
  };

  const wanted = ctx.params[0];
  const wantedRoll = wanted && dash.open_rolls.some((r) => String(r.number) === wanted) ? wanted : "";
  if (wantedRoll) rollSel.value = wantedRoll;
  const savedDraft = loadDraft<FrameDraft>(DRAFT_KEY);
  if (savedDraft && !dash.open_rolls.some((r) => String(r.number) === savedDraft.roll)) {
    clearDraft(DRAFT_KEY);
  }
  const draft =
    savedDraft &&
    dash.open_rolls.some((r) => String(r.number) === savedDraft.roll) &&
    (!wantedRoll || wantedRoll === savedDraft.roll)
      ? savedDraft
      : null;
  if (draft) rollSel.value = draft.roll;
  updateRollMeta();

  // ---- Datum / Uhrzeit ----
  let dtTouched = false;
  const setNow = () => {
    dateInput.value = todayStr();
    timeInput.value = nowTimeStr();
    updateWhen();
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
  updateWhen();
  dateInput.addEventListener("input", () => (dtTouched = true));
  timeInput.addEventListener("input", () => (dtTouched = true));
  // Datum/Uhrzeit-Zeile öffnet die Details und springt zum Datum (ohne Tastatur/Picker zu öffnen).
  qs(el, "#whenBtn").onclick = () => {
    frameDetails.open = true;
    dateInput.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  qs(el, "#nowBtn").onclick = () => {
    setNow();
    dtTouched = false;
  };
  const onVisible = () => {
    if (!ctx.alive()) {
      document.removeEventListener("visibilitychange", onVisible);
      return;
    }
    if (document.visibilityState === "visible" && !dtTouched) setNow();
  };
  document.addEventListener("visibilitychange", onVisible);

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
    if (!ctx.alive() || String(roll) !== rollSel.value) return;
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
    lastMotifs = recent.length ? recent.slice(0, 3) : s?.motif ? [s.motif] : [];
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
  rollSel.onchange = () => {
    lensTouched = false;
    shutterTouched = false;
    apertureTouched = false;
    updateRollMeta();
    void applySuggestion(Number(rollSel.value));
  };
  void applySuggestion(Number(rollSel.value));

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
  motif.addEventListener("blur", () => window.setTimeout(() => (motifSuggest.hidden = true), 150));
  // Auswahl bei "click" statt "pointerdown": Die Liste bleibt bis zum Klick sichtbar, dadurch landet
  // der Klick auf dem Button und nicht (Ghost-Klick) auf dem dahinterliegenden Formularfeld. preventDefault
  // unterbindet zudem, dass das umgebende <label> das Textarea fokussiert (iOS-Tastatur geht sonst auf).
  motifSuggest.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>(".suggest-item");
    if (!btn) return;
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
        setGpsNote(`<span class="gps-ok">${pinIconHtml()}<span>Standort gefunden</span></span>`);
        updateDetailsSummary();
        void loadPlaces();
      },
      () => {
        if (ctx.alive()) setGpsNote("Kein GPS – Ort bitte eintippen.");
      },
      { timeout: 8000, maximumAge: 60_000 },
    );
  } else {
    setGpsNote("Kein GPS – Ort bitte eintippen.");
  }

  // ---- Speichern ----
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const roll = Number(rollSel.value);
    // Fehler als Toast über der Leiste: Eine Meldung oben im Formular würde alles nach unten schieben.
    if (!roll) return toast("Bitte einen Film auswählen.", "error");
    if (!dateInput.value || !timeInput.value) {
      frameDetails.open = true;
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
    const rollInfo = dash.open_rolls.find((r) => r.number === roll);
    const label = m || `${rollInfo?.camera.name ?? "Film"} #${roll}`;
    const beforeCount = currentCount();

    const finishSave = (newCount: number, message: string, action?: ToastAction) => {
      rollCounts.set(roll, newCount);
      if (Number(rollSel.value) === roll) {
        if (!dtTouched) setNow();
        if (m) lastMotifs = [m, ...lastMotifs.filter((x) => x !== m)].slice(0, 3);
        motif.value = "";
        motifSuggest.hidden = true;
        updateMotifRecent();
        countInput.value = "1";
        updateSaveLabel();
        clearDraft(DRAFT_KEY);
        settleMotif();
      }
      updateRollMeta();
      // Bei schnellen Serien nur die letzte Meldung (mit ihrem Rückgängig) zeigen, nicht stapeln.
      toast(message, "ok", action ? 9000 : 5000, action, SAVE_TOAST);
    };

    const saveOffline = async () => {
      payload.recorded_at = submittedAt;
      await enqueue(payload, roll, label);
      const clientId = payload.client_id;
      finishSave(
        beforeCount + count,
        `${count === 1 ? "Aufnahme" : `${count} Aufnahmen`} offline gespeichert – wird später gesendet.`,
        clientId
          ? {
              label: "Rückgängig",
              onClick: async () => {
                await removeQueued(clientId);
                rollCounts.set(roll, beforeCount);
                updateRollMeta();
                toast("Offline-Aufnahme verworfen.", "ok", 3500, undefined, SAVE_TOAST);
              },
            }
          : undefined,
      );
    };

    await withBusy(submits, async () => {
      try {
        if (navigator.onLine === false) return await saveOffline();
        if ((await queueCount()) > 0) await flushQueue().catch(() => undefined);
        const frames = await api.post<Frame[]>(`/api/v2/rolls/${roll}/frames`, payload, { timeoutMs: 15000 });
        const first = frames[0];
        const last = frames[frames.length - 1];
        const where =
          first && last ? (first.position === last.position ? ` (Nr. ${first.position})` : ` (Nr. ${first.position}–${last.position})`) : "";
        finishSave(
          beforeCount + count,
          `${count === 1 ? "Aufnahme" : `${count} Aufnahmen`} gespeichert${where}.`,
          frames.length
            ? {
                label: "Rückgängig",
                onClick: async () => {
                  try {
                    const ordered = [...frames].sort((a, b) => b.position - a.position);
                    for (const f of ordered) await api.del(`/api/v2/frames/${f.id}`);
                    rollCounts.set(roll, beforeCount);
                    updateRollMeta();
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
    roll: rollSel.value,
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
    updateWhen();
    updateDetailsSummary();
  };
  form.addEventListener("input", persistDraft);
  form.addEventListener("change", persistDraft);

  // Vorschlagsliste endet über der Speicherleiste statt dahinter (bei offener Tastatur ist wenig Platz).
  const saveBar = qs(el, ".save-bar");
  const motifField = qs(el, ".motif-field");
  function fitSuggest(): void {
    if (motifSuggest.hidden) return;
    const barTop = saveBar.getBoundingClientRect().top;
    const listTop = motifField.getBoundingClientRect().bottom;
    const space = barTop > listTop ? barTop - listTop - 8 : 240;
    motifSuggest.style.maxHeight = `${Math.round(Math.max(132, Math.min(240, space)))}px`;
  }

  // Auf iOS liegt eine fixe Leiste sonst hinter der Tastatur. Pro Frame höchstens einmal und nur bei
  // echter Änderung setzen; die Leiste wird per transform verschoben (kein Layout, weniger Ruckeln).
  const vv = window.visualViewport;
  let lastOffset = -1;
  let raf = 0;
  const applyKeyboardOffset = () => {
    raf = 0;
    if (!ctx.alive()) {
      vv?.removeEventListener("resize", updateKeyboardOffset);
      vv?.removeEventListener("scroll", updateKeyboardOffset);
      document.documentElement.style.removeProperty("--keyboard-offset");
      return;
    }
    const offset = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
    if (offset === lastOffset) return;
    lastOffset = offset;
    document.documentElement.style.setProperty("--keyboard-offset", `${offset}px`);
    fitSuggest();
  };
  function updateKeyboardOffset(): void {
    if (!raf) raf = requestAnimationFrame(applyKeyboardOffset);
  }
  vv?.addEventListener("resize", updateKeyboardOffset);
  vv?.addEventListener("scroll", updateKeyboardOffset);
  applyKeyboardOffset();
}
