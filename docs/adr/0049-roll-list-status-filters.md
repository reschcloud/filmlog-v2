# ADR-0049: Status filter toggles in the film list

- Status: accepted
- Date: 2026-12-14

## Context

ADR-0048 brought open rolls back to the "Filme" list. The list still had a single "Archivierte anzeigen"
checkbox; users want explicit filters for the stages they look at most.

## Decision

- Replace the archive checkbox with three independent filter toggles:
  - **Offen** loads `offen` and `abgeschlossen` (not yet developed),
  - **Entwickelt** loads `entwickelt` and `gescannt`,
  - **Archiviert** loads `archiviert`.
- Default: **Offen** and **Entwickelt** active, **Archiviert** inactive, so all non-archived rolls are
  shown initially.
- The selection is kept for the browser session like the previous checkbox. With no filter active the
  list shows a hint instead of requesting all statuses; an active filter with no matches shows an empty
  state.
- Group headings inside the list stay separate (`Offen`, `Abgeschlossen (nicht entwickelt)`,
  `Entwickelt`, `Gescannt`, `Archiviert` per year).

## Consequences

- Users can hide finished-to-scan or archived rolls without losing the quick overview of active work.
- Fetching still asks the API only for the statuses of active filters.

## Alternatives considered

- **Five status checkboxes** – rejected by user feedback; three stage buckets are enough.
- **Segmented single-choice tabs** – would hide the default combination of open and developed rolls.
