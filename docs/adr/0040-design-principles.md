# 0040 – Follow the shared design principles, with Filmlog's field deviations

- Status: accepted
- Date: 2026-12-11

## Context

The reschcloud apps share design principles
(<https://github.com/reschcloud/project-template/blob/main/DESIGN.md>). Filmlog is a field
app used one-handed on a phone while taking pictures; several of its design rules came
before DESIGN.md and partly fed into it (ADR-0025, 0026, 0028).

## Decision

- The UI follows DESIGN.md: calm main view, remove instead of shrink, state as dot plus word,
  no surprises, works offline, Auto/Light/Dark with live system switching (ADR-0025,
  ADR-0026), hover only with `(hover: hover)`, tap targets ≥ 44 px, inputs ≥ 16 px on touch
  (ADR-0028), browser back instead of back arrows (ADR-0027), no third-party resources
  (ADR-0041).
- Deviations of this app:
  - **Type scale instead of one size:** the field UI uses a small scale (`--small`,
    `--medium`, display headings) for reading at arm's length (ADR-0022, ADR-0030), as
    DESIGN.md allows for field apps.
  - **Own tokens and fonts:** Filmlog keeps its token names, its warm accent colors
    (ADR-0023, ADR-0025) and the shipped fonts TMT Limkin and Nunito (ADR-0030,
    ADR-0035); mapping them to the shared token names would need its own ADR.
  - **Few signs instead of an icon set:** the UI uses text and a few characters for
    direction (ADR-0024) instead of Material Design Icons.
  - **German only for now:** see ADR-0042.
  - **Fixed places:** version and update state are in the settings; sign-out is in the
    settings, not in a top bar, because the top of the field UI belongs to the workflow.

## Consequences

New UI elements use the existing tokens; a new color needs a value for both themes. The
deviations are listed in `docs/backlog.md` where they could be resolved later.
