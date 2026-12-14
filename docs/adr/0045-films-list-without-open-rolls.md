# 0045 – Films list without open rolls

- Status: superseded by 0048
- Date: 2026-12-14

## Context

The "Filme" list grew out of the reference view of ADR-0032: status check, film data, frames. It
also listed open rolls in a leading group "Offen". Open rolls are already the main content of the
start page, where the capture process begins (ADR-0001/0032), and a roll stays open for weeks.
The list was therefore dominated by rolls that are still in the camera, while its actual purpose
is looking up finished work, and an open roll was the only reason the list needed the status
action "Abschließen" next to "Details".

## Decision

- The **"Filme" list shows only finished rolls**: `abgeschlossen`, `entwickelt`, `gescannt` and –
  with the existing checkbox – `archiviert`. It requests exactly those statuses from
  `/api/v2/rolls?status=…`; open rolls are not loaded.
- Open rolls appear on the start page (open roll cards) and behind the capture route
  `#neue-aufnahme/<nummer>`; their detail page is one tap from the start page, as before.
- The empty state names the start page ("Offene Filme stehen auf der Startseite").
- Everything else from ADR-0032 stays: a tap on a row opens `#film/<nummer>`, status changes and
  "Abschließen" remain available in the list for the rolls it shows and on the detail page.

## Consequences

- The list becomes an archive of finished and archived rolls and no longer mixes the two
  workflows; the start page stays the only place where open rolls are listed.
- Changing the status of an open roll takes one tap more: start → roll → detail.
- The list is the only view with a status filter. A later overview of *all* rolls (for example an
  export or a backlog of open rolls) needs a new decision.

## Alternatives considered

- **Keep the "Offen" group** – the status quo: duplicates the start page and pushes finished rolls
  down in a list meant for looking things up.
- **Show open rolls only while the list is empty** – a list whose content changes with unrelated
  state, and the empty state would no longer be an empty state.
- **Hide open rolls only visually but keep fetching them** – wasted data and a second, hidden
  definition of what the list contains.
- **Move open rolls to their own view** – a new navigation entry for what the start page already
  shows.
