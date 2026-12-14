# ADR-0048: Open rolls in the film list and editable frames on developed rolls

- Status: accepted
- Date: 2026-12-14

## Context

ADR-0045 removed open rolls from the "Filme" list to keep the list focused on finished work. In
practice, the detail view reached through the list is also where frame lists are corrected, and
open rolls need to be reachable there quickly. In addition, developed rolls were meant to stay
correctable (bonus frames, reordered or duplicate entries), but the detail view only offered the
capture route for open rolls and had no duplicate action.

## Decision

- The **"Filme" list shows all non-archived rolls again**, with a leading "Offen" group before
  "Abgeschlossen (nicht entwickelt)", "Entwickelt" and "Gescannt"; archived rolls stay behind the
  existing checkbox. A tap still opens the detail page (ADR-0032), and status actions stay in the
  list. The startup page keeps its direct capture route for open rolls (ADR-0001).
- **All non-archived rolls are editable**, including `abgeschlossen`, `entwickelt` and `gescannt`:
  frames can be edited, deleted and inserted before/after, and the detail page offers an "Aufnahme"
  action for non-open rolls that inserts a new frame at the end. Open rolls keep their link to the
  capture view. Archived rolls remain read-only (ADR-0013).
- The frame edit form gains a **"Duplizieren"** action: it copies the saved frame (all fields
  including motif, location, lens, exposure, flash and GPS) to the next position via the existing
  `POST /api/v2/rolls/{n}/frames` endpoint. No separate duplicate endpoint is added.
- Appending or inserting a frame into a non-open roll keeps the neighbor timestamp instead of
  `now()`, so edited old rolls do not jump to the top of "Zuletzt".

## Consequences

- The film list again shows open rolls (duplicating the start page's open-roll cards), but now the
  list is the consistent place for every roll's detail and frame corrections.
- The backend rule that only open rolls can append without an explicit position stays; the UI always
  sends an explicit position when inserting into a closed roll.
- A duplicate is a normal frame and can be edited or deleted like any other.

## Alternatives considered

- **Keep open rolls only on the start page** – rejected by user feedback; editing a frame list took
  too many taps.
- **Make only developed rolls editable** – inconsistent with the existing backend rule that only
  `archiviert` is read-only; all non-archived rolls are handled the same way.
- **Separate duplicate API endpoint** – unnecessary; inserting one frame at `position + 1` with the
  copied fields already works idempotently with `client_id`.
