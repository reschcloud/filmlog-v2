// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2

import type { Frame, FilmType, Roll, RollStatus } from "../types";
import { escapeHtml } from "./escape";
import { formatDate } from "./dates";
import { icon } from "./icons";

export const TYPE_LABELS: Record<FilmType, string> = {
  sw: "S/W",
  farbe: "Farbe",
  dia: "Dia",
  anderes: "Anderes",
};

export const CAMERA_FORMATS: { value: string; label: string }[] = [
  { value: "35mm", label: "35mm" },
  { value: "halbformat", label: "Halbformat" },
  { value: "6x4.5", label: "6×4,5" },
  { value: "6x6", label: "6×6" },
  { value: "6x7", label: "6×7" },
  { value: "6x9", label: "6×9" },
  { value: "4x5", label: "4×5" },
  { value: "instant", label: "Sofortbild" },
  { value: "anderes", label: "Anderes" },
];

export const FILM_FORMATS: { value: string; label: string }[] = [
  { value: "35mm", label: "35mm" },
  { value: "120", label: "120" },
  { value: "4x5", label: "4×5" },
  { value: "instant", label: "Sofortbild" },
  { value: "anderes", label: "Anderes" },
];

export const FILM_TYPES: { value: string; label: string }[] = (Object.keys(TYPE_LABELS) as FilmType[]).map(
  (k) => ({ value: k, label: TYPE_LABELS[k] }),
);

export const STATUS_LABELS: Record<RollStatus, string> = {
  offen: "Offen",
  abgeschlossen: "Abgeschlossen",
  entwickelt: "Entwickelt",
  gescannt: "Gescannt",
  archiviert: "Archiviert",
};

/** Runder Typ-Marker direkt hinter dem Filmnamen. */
export function typeBadgeHtml(type: FilmType | string | null | undefined): string {
  if (type !== "sw" && type !== "farbe" && type !== "dia") return "";
  const label = TYPE_LABELS[type];
  return `<span class="type-badge type-badge-${type}" role="img" aria-label="${label}" title="${label}"></span>`;
}

/** Filmname plus Marker; der Marker bleibt am letzten Wort, auch wenn der Name umbricht. */
export function filmWithTypeHtml(name: string, type: FilmType | string | null | undefined): string {
  const badge = typeBadgeHtml(type);
  if (!badge) return escapeHtml(name);
  const safe = escapeHtml(name);
  const cut = safe.lastIndexOf(" ");
  const head = cut > 0 ? safe.slice(0, cut + 1) : "";
  const tail = cut > 0 ? safe.slice(cut + 1) : safe;
  return `${head}<span class="type-badge-keep">${tail}&nbsp;${badge}</span>`;
}

export function expiryPillHtml(years: number): string {
  if (!years || years <= 0) return "";
  return `<span class="ablauf-pille">${years} Jahr${years === 1 ? "" : "e"} abgelaufen</span>`;
}

export function fillBarHtml(count: number, capacity: number): string {
  if (!capacity) return "";
  const pct = Math.min(100, Math.round((count / capacity) * 100));
  return `<div class="dashboard-fill-track"><div class="dashboard-fill-bar" style="width:${pct}%"></div></div>`;
}

export function rollTitle(r: Pick<Roll, "number" | "film_stock">): string {
  return `${r.film_stock.name} #${r.number}`;
}

const COORD_RE = /^\s*-?\d{1,3}(?:[.,]\d+)?\s*,\s*-?\d{1,3}(?:[.,]\d+)?\s*$/;

export function isCoordinateText(text: string | null | undefined): boolean {
  return !!text && COORD_RE.test(text.trim());
}

/** Kleiner Standort-Pin statt roher Koordinaten. */
export function pinIconHtml(label = "Standort gefunden"): string {
  return `<span class="pin-icon" title="${escapeHtml(label)}">${icon("map-marker-outline", label)}</span>`;
}

/** Ortsname, sonst Pin, wenn eine Position/Koordinate vorhanden ist. */
export function locationHtml(
  locationText: string | null | undefined,
  lat?: number | null,
  lon?: number | null,
): string {
  const text = (locationText ?? "").trim();
  if (text && !isCoordinateText(text)) return escapeHtml(text);
  if (text || (typeof lat === "number" && typeof lon === "number")) return pinIconHtml();
  return "";
}

export interface CaptureSummaryValues {
  shutter?: string | null;
  aperture?: string | null;
  lens?: string | null;
  place?: string | null;
  lat?: number | null;
  lon?: number | null;
  /** GPS-Abfrage ist gescheitert: der Pin wird dann als Warnung gezeigt. */
  gpsFailed?: boolean;
}

/**
 * Chips für die eingeklappte Detailzeile des Aufnahmeformulars (ADR-0031, ADR-0044): nur gesetzte
 * Werte, Datum/Uhrzeit und das Wort „Details“ stehen dort nicht mehr. Ein leerer Rückgabewert lässt
 * die Zeile „Details“ als einziges Aufklapp-Ziel stehen.
 */
export function captureSummaryChips(v: CaptureSummaryValues): string {
  const text = (value: string) => `<span class="detail-chip-text">${escapeHtml(value)}</span>`;
  const chips: string[] = [];
  if (v.shutter) chips.push(`<span class="detail-chip">${text(v.shutter)}</span>`);
  if (v.aperture) chips.push(`<span class="detail-chip">${text(v.aperture)}</span>`);
  if (v.lens) chips.push(`<span class="detail-chip">${text(v.lens)}</span>`);
  const place = (v.place ?? "").trim();
  const placeName = place && !isCoordinateText(place) ? place : "";
  if (v.gpsFailed) {
    chips.push(
      `<span class="detail-chip detail-chip-warn">${pinIconHtml("Kein Standort gefunden")}${
        placeName ? text(placeName) : ""
      }</span>`,
    );
  } else if (placeName) {
    chips.push(`<span class="detail-chip">${pinIconHtml()}${text(placeName)}</span>`);
  } else if (place || (typeof v.lat === "number" && typeof v.lon === "number")) {
    chips.push(`<span class="detail-chip">${pinIconHtml()}</span>`);
  }
  return chips.join("");
}

/** Meta-Zeile einer Aufnahme: nur gesetzte Werte, Koordinaten als Pin. */
export function frameMetaHtml(f: Frame): string {
  return [
    f.lens_name ? escapeHtml(f.lens_name) : "",
    f.shutter ? escapeHtml(f.shutter) : "",
    f.aperture ? escapeHtml(f.aperture) : "",
    f.flash ? "Blitz" : "",
    escapeHtml(`${formatDate(f.date)} ${f.time || ""}`.trim()),
    locationHtml(f.location_text, f.lat, f.lon),
  ]
    .filter(Boolean)
    .join(" · ");
}
