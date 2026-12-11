# 0042 – Follow the reschcloud project standard 1.0, with recorded deviations

- Status: accepted
- Date: 2026-12-11

## Context

All reschcloud apps follow one project standard
(<https://github.com/reschcloud/project-template/blob/main/STANDARD.md>). Filmlog is older
than the standard and in production; most parts could be adopted directly, some would need
larger work or would break existing habits.

## Decision

Filmlog follows the standard 1.0: repository layout (`LICENSE`, `LICENSES/`, `REUSE.toml`,
`THIRD_PARTY_NOTICES.md`, `docs/release-notes/`, `docs/backlog.md`, `scripts/`), README
order, the setup.sh contract (ADR-0038), the update check (ADR-0039), ADR format
(ADR-0037), license EUPL-1.2 (ADR-0035) with SPDX headers and `reuse lint` in CI, design
principles (ADR-0040), network access (ADR-0041), `ci.yml`/`release.yml` with secret scan
and shellcheck, `AGENTS.md` as the single source for agents. These deviations are deliberate:

- **Code comments stay German.** Identifiers are English; comments and docstrings are
  German throughout. Translating them file by file would mix languages for a long time;
  new modules may be written in English, and a module is translated as a whole when it is
  reworked (backlog). English from now on: `AGENTS.md`, new ADRs, workflow files,
  `setup.sh`, commit messages. README, release notes, `.env.example`, error messages and UI
  stay German (audience).
- **UI German only.** DESIGN.md asks for German and English. Filmlog has one user group
  today; the dictionaries for all views are a larger piece of work (backlog).
- **Release notes are German** and use `## Beim Update beachten`; the standard accepts both
  headings. Older notes (up to v2.11.0) have a section "Update" instead; `setup.sh` reads
  only notes of releases newer than the installed one, so they are never shown.
- **The sign-in password is stored in `.env`** (ADR-0036, ADR-0038) instead of being shown
  once and kept out of `.env`.
- **`docs/API.md` stays:** it is the API contract (ADR-0005) and is checked against
  `frontend/src/types.ts`.
- **Environment variables without the prefix stay:** `PUID`/`PGID` (container
  convention), `FORWARDED_ALLOW_IPS` (read by uvicorn), `TZ`.

## Consequences

The deviations that could be resolved later are listed in `docs/backlog.md`; each change
gets its own ADR.
