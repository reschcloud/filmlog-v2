# 0043 – Material Design Icons for the remaining signs

- Status: accepted
- Date: 2026-12-11

## Context

ADR-0024 reduced the UI to words for actions and a few characters for direction and native
controls (`›` disclosure, `−`/`+` stepper, `✓` checkbox, `×` close, `↩`, the location pin,
the pending marker `•`). These characters come from the system font: they render
differently per device, sit unevenly on the baseline, and some are missing in the shipped
fonts. ADR-0040 kept this as a deviation from DESIGN.md section 3, which names Material
Design Icons (MDI) as the icon set of all reschcloud web apps.

## Decision

- The signs that remain under ADR-0024 are drawn as **MDI icons** instead of characters:
  `chevron-right` (disclosure, rotated 90° when open), `minus`/`plus` (stepper and the
  `+` in "+ Aufnahme"), `check` (checkbox), `close` (toast and update hint), `undo-variant`,
  `map-marker-outline` (location pin) and `cloud-upload-outline` (frame waiting in the
  offline queue).
- Only the used icons are shipped, generated from the pinned `@mdi/svg` version by
  `frontend/scripts/mdi_icons.py` into `src/lib/icons-mdi.ts` (path data for inline SVG,
  `icon()`/`iconElement()` in `src/lib/icons.ts`) and `src/icons-mdi.css` (data URIs for CSS
  masks on pseudo-elements). No icon font, no CDN. A new icon is added to the script's list
  and the script is run again.
- Icons take `currentColor`; an icon without text next to it has `aria-label` and `title`.
- **The rest of ADR-0024 stays:** actions are German verbs, not icons; no icon-only action
  buttons in lists; no emoji. Typographic characters in text (`×` in "2×", `…`, `·`) are
  text, not icons.

This supersedes ADR-0024 in the parts "Kein eigener SVG-Iconsatz" and the characters for
direction and native controls, and removes the deviation "Few signs instead of an icon set"
from ADR-0040.

## Consequences

- Signs look the same on every device and align with the text.
- MDI is third-party code: version and license are in `THIRD_PARTY_NOTICES.md`, the license
  text in `frontend/public/licenses/MDI-Apache-2.0.txt`, the generated files in `REUSE.toml`.
- Changing the MDI version means editing `MDI_VERSION` in the script, running it and checking
  the license entries.
- A new sign still needs a reason under ADR-0024: an icon replaces a sign, not a word.

## Alternatives considered

- **Keep the characters** – rendering depends on the device font; deviates from DESIGN.md.
- **MDI web font or the whole `@mdi/js` package** – ships thousands of unused icons; the
  font also needs a third-party or large local file.
- **Replace action words with icons too** – rejected in ADR-0024 for the field (no
  tooltips on the phone); unchanged.
