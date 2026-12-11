// SPDX-FileCopyrightText: 2026 Michael Resch
// SPDX-License-Identifier: EUPL-1.2
//
// Material Design Icons as inline SVG (ADR-0043). Only the icons listed in scripts/mdi_icons.py exist.
import { escapeHtml } from "./escape";
import { MDI_PATHS, type MdiName } from "./icons-mdi";

/**
 * Icon in Textgröße und Textfarbe (currentColor). Ohne `label` ist es Schmuck neben einem Wort
 * (aria-hidden); mit `label` steht es allein und wird vorgelesen.
 */
export function icon(name: MdiName, label?: string): string {
  const a11y = label
    ? `role="img" aria-label="${escapeHtml(label)}"`
    : `aria-hidden="true"`;
  return `<svg class="mdi mdi-${name}" viewBox="0 0 24 24" ${a11y} focusable="false"><path d="${MDI_PATHS[name]}"/></svg>`;
}

/** Dasselbe als DOM-Element, für Stellen, die ohne innerHTML arbeiten. */
export function iconElement(name: MdiName, label?: string): Element {
  const tpl = document.createElement("template");
  tpl.innerHTML = icon(name, label);
  return tpl.content.firstElementChild!;
}
