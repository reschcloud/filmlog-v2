# 0037 – Record architecture decisions as ADRs in the standard format

- Status: accepted
- Date: 2026-12-11

## Context

Filmlog has recorded its decisions as ADRs since the start (0001–0036, German, header
`# ADR-NNNN: …` with `**Status:**`/`**Datum:**`). The reschcloud project standard 1.0
(section 5) fixes one format for all apps: English, header `# NNNN – Title` with
`Status:`/`Date:`, template `docs/adr/template.md`.

## Decision

- Decisions with real alternatives or a non-obvious reason are recorded in
  `docs/adr/NNNN-kebab-title.md` and listed in `docs/adr/README.md`.
- From 0037 on, ADRs are written in English with `template.md`. Status values: proposed,
  accepted, superseded by NNNN, deprecated. A partial replacement is named in the new ADR
  ("Supersedes in part") and in the index.
- ADRs 0001–0036 stay as they are: accepted ADRs are not rewritten, and translating them
  would change 36 documents without changing a decision.
- `AGENTS.md` and the README describe the current state and link to the ADRs.

## Consequences

The index mixes German (0001–0036) and English titles. Readers find the language switch
explained at the top of `docs/adr/README.md`.

## Alternatives considered

- **Translate 0001–0036** – much churn, and the standard says accepted ADRs are not rewritten.
- **Keep writing German ADRs** – would deviate from every other reschcloud app.
