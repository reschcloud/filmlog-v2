# AGENTS.md

Instructions for coding agents working on Filmlog. This file is the single source of
truth; `CLAUDE.md` only points here. Keep it current: when a command, an invariant or a
convention changes, change it here in the same commit.

Follows the reschcloud project standard 1.0
(<https://github.com/reschcloud/project-template/blob/main/STANDARD.md>), with the
deviations in [ADR-0042](docs/adr/0042-reschcloud-standard.md).

## Overview

Filmlog documents analog film photography: rolls, frames with exposure data, cameras, lenses
and film stocks, used in the field as a phone PWA. Self-hosted, one user, one operator.

Stack: Python 3.12, FastAPI, SQLAlchemy 2, Alembic, SQLite (WAL, no database server);
Vanilla TypeScript + Vite PWA served by the backend; one Docker container. Image
`ghcr.io/reschcloud/filmlog-v2`.

## Commands

```sh
# setup (backend/)
pip install -e '.[dev]'

# verify: run all of these before finishing a change
(cd backend && pytest && ruff check filmlog tests)      # tests against a tmp SQLite; ruff line length 120
(cd frontend && npm run build)                          # tsc --noEmit && vite build (type check)
reuse lint                                              # licensing
shellcheck -s sh -S warning $(git ls-files '*.sh')      # shell scripts

# run locally
FILMLOG_DATA_DIR=./devdata FILMLOG_ADMIN_PASSWORD=geheim1234 FILMLOG_SECURE_COOKIES=false \
  FILMLOG_UPDATE_CHECK=false uvicorn filmlog.main:app --reload       # backend/, port 8000
(cd frontend && npm run dev)                                        # Vite dev server, proxies to :8000
docker compose -f compose.yaml -f compose.dev.yaml up -d --build    # container from the checkout
                                                                    # (.env needs FILMLOG_VERSION=dev)

# single test block
(cd backend && pytest tests/test_api.py -k roll)

# new migration after a model change (backend/)
python -c "from filmlog.migrate import alembic_config as a; from alembic import command; command.revision(a(), message='x', autogenerate=True)"

# release (see "Release")
./scripts/release.sh X.Y.Z

# GitHub settings: Dependabot alerts and security updates, secret scanning and push
# protection must be on (--check to verify)
./scripts/github-settings.sh
```

Node is often not installed on the development machine; build in a container instead:
`docker run --rm -u $(id -u):$(id -g) -e HOME=/tmp -v "$PWD":/app -w /app node:26-alpine sh -c "npm install && npm run build"`
(in `frontend/`). Python likewise in `python:3.12-slim` (venv outside the repository).

## Architecture

- `backend/filmlog/` – FastAPI app. Entry `main.py::create_app` (routers, SPA fallback, cache
  headers; lifespan runs migrations, `auth.sync_password` and starts the update check).
  `models.py` (SQLAlchemy 2), `services.py` (serialization, roll numbers, inserting/deleting
  frames), `units.py` (parsers/normalization for shutter speed, aperture, ISO, presets),
  `importer.py` (v1 YAML), `auth.py`, `passkeys.py` (ADR-0052), `cli.py`, `updatecheck.py` (ADR-0039), `tiles.py`
  (map tile proxy, ADR-0041), `routers/*`.
- `frontend/` – Vite + TypeScript, hash routes (`#film/42/5`), one file per view in
  `src/views/`. Built in the Docker build and served by the backend.
- `client/` – standalone Filmlog client that writes EXIF via ExifTool (uses `/api/v2` with a bearer
  token). The release workflow builds a Windows EXE with bundled ExifTool into `client/bin/` for the
  server image; the Python script ZIP remains the fallback.
- `docs/API.md` – the binding API contract (ADR-0005). On every API change update it **and**
  `frontend/src/types.ts`.
- Operation: `compose.yaml` (service `app`), `.env.example`, `setup.sh` (template script of the
  standard plus Filmlog hooks and `uninstall`, ADR-0038), `docker-entrypoint.sh`.

## Invariants and pitfalls

Database and migrations:

- SQLite with WAL under `FILMLOG_DATA_DIR` (default `/data`, file `filmlog.db`). Change the model,
  then generate a migration (command above). Migrations run automatically at startup and only
  forward; `rolls.number` is never reused (`meta.next_roll_number`).
- Migrations run with `PRAGMA foreign_keys=OFF` (`migrations/env.py`) so that batch rebuilds do not
  delete dependent rows through `ON DELETE CASCADE`; `foreign_key_check` runs afterwards. Keep it.
- The FTS5 index `frames_fts` and its triggers live in `migrations/versions/0001_initial.py`; change
  them there, not in `models.py` (its `FTS_DDL` constant is unused).
- `rolls.frame_count`/`last_frame_at` are denormalized and maintained in
  `services.refresh_roll_stats`; call it after every frame change. Frame positions are shifted in
  `services.py` (no UNIQUE constraint: SQLite cannot defer constraint checks).

Auth and API:

- Single user without a user name (ADR-0051): sign-in with the password only; one row in `users`.
  **`FILMLOG_ADMIN_PASSWORD` is the only source** and is applied on every start
  (`auth.sync_password`; a change ends all sessions, API tokens stay). Missing, shorter than 8
  characters or a placeholder (`change-me`, `bitte-aendern`): the app starts, but login answers 503.
  No password change in the UI or CLI; change `.env`, then `docker compose up -d`.
  "Remember" lasts `FILMLOG_SESSION_DAYS` (default 30) days, otherwise
  `FILMLOG_SESSION_HOURS_SHORT` (12) hours; rate limiting stays per IP.
- The sign-in form (`views/login.ts`) has one text field, the password: `id="password"` with a separate
  `<label for>` and `autocomplete="current-password"`, no user name field, not even a hidden one. This
  is the markup of pishow, where Strongbox on iOS offers AutoFill (ADR-0051); do not nest the input
  in its label.
- Passkeys (ADR-0052, `passkeys.py`, `lib/passkey.ts`) are an addition; the password from `.env` always
  works. The domain comes from the `Origin` header and is stored with each passkey. Challenges live in
  memory (one process), once and 5 minutes. User verification is required. Adding one needs the
  password again; API tokens cannot manage passkeys (`auth.require_browser_user`). They survive a new
  password; deleting one ends the sessions started with it (`sessions.passkey_id`). Errors inside a
  valid session must not be 401: the frontend shows the login then.
- Two ways to authenticate: session cookie `filmlog_session` or `Authorization: Bearer flt_…`.
  **CSRF:** with cookie auth every non-GET request needs the header `X-Filmlog: 1`; bearer is exempt.
- Errors are always `{"error": "German message"}`; validation errors go through a handler in
  `main.py` (422).
- Timestamps are local and naive `YYYY-MM-DDTHH:MM:SS`, dates `YYYY-MM-DD`, times `HH:MM`.
- Shutter speed and aperture are normalized on the server (`1/125s` → `1/125`, `5,6` → `f/5.6`) and
  also stored as numbers (`shutter_seconds`, `f_number`); sort by those, never by the label.
- `FILMLOG_SECURE_COOKIES` defaults to `true`; set it to `false` for plain-HTTP development.

Frontend and PWA:

- Field core process: tapping an open roll always opens capture directly; the detail page is a
  separate "Details" action (ADR-0001). Do not change this without a new ADR.
- `index.html`/`sw.js`/manifest are served with `no-cache`, `/assets/*` immutable (`main.py`). Do not
  override these cache rules in the reverse proxy.
- The offline queue lives in IndexedDB (`frontend/src/lib/queue.ts`); frames are sent idempotently
  with `client_id`. Keep that idempotency when changing `POST /rolls/{n}/frames`.
- Offline decisions go through `frontend/src/lib/connection.ts`: `isOffline()` for safe queue
  decisions, `isNetworkBlocked()` for hard aborts. Never check `navigator.onLine` directly.
- Icons are Material Design Icons (ADR-0043), only those listed in
  `frontend/scripts/mdi_icons.py`; add a name there and run the script (`python3 scripts/mdi_icons.py`
  in `frontend/`, downloads the pinned `@mdi/svg`). Use `icon()`/`iconElement()` from `src/lib/icons.ts`
  in markup, the `--mdi-<name>` mask variables in CSS. Actions stay German words (ADR-0024).
- PWA updates go through `frontend/src/lib/updateWatcher.ts` (no direct reload, ADR-0034). The
  release hint comes from the server (`GET /api/v2/system`, `frontend/src/lib/updateCheck.ts`).
- The browser loads nothing from third parties: map tiles come through `/api/v2/tiles/…`
  (`FILMLOG_MAP_TILES`), the update check runs on the server (`FILMLOG_UPDATE_CHECK`).

Docker and operation:

- Inside the container the app listens on **8000** (uvicorn, healthcheck, `EXPOSE`); compose
  publishes `${FILMLOG_BIND:-127.0.0.1}:${FILMLOG_PORT:-8001}`. The dev server also uses 8000 on the
  host; that is fine because the container port is not published as 8000.
- `docker-entrypoint.sh` starts as root, fixes the owner of `/data` to `PUID:PGID` and drops
  privileges. Therefore **no** `USER` in the Dockerfile and never create files as root in the data
  directory. The `filmlog` CLI drops root as well.
- `setup.sh` cleans up before it writes (ADR-0053). Only automatic archives count for `KEEP_BACKUPS`;
  backups made by hand are never deleted.
- The image version is pinned as `FILMLOG_VERSION` in `.env`; `setup.sh update` changes it. A git
  checkout is a development setup; `setup.sh` refuses to update it.
- Reverse proxy configuration (Apache/Caddy) deliberately does **not** belong in the repository; the
  README has the standard Caddy example.
- v1 data: `filmlog import-v1 <db.yaml> [optionen.yaml] [--dry-run]` or upload in the UI. The import
  is idempotent (skips existing roll numbers) and rolls back with `--dry-run`.

## Tests

- `backend/tests/conftest.py` sets the environment (`FILMLOG_UPDATE_CHECK=false`, data in
  `tmp_path`), clears the `get_settings()` cache, the global engine in `filmlog.db` and the update
  check state; `TestClient(app)` runs as a context manager so that the lifespan runs. New fixtures
  must follow this pattern, otherwise state and environment leak between tests.
- Sign-in in tests: password `geheim1234` (no user name). After sign-in set `X-Filmlog: 1`, otherwise
  403 (CSRF).
- `test_setup_script.py` runs `setup.sh` with stand-ins for `docker` and `curl`.
- Network access is always faked: `test_system.py` replaces `urlopen`/`tiles._fetch`.
- The frontend has no unit tests; `npm run build` checks the types. UI routes and DOM states are
  checked by hand on a phone (`docs/backlog.md`, "Am echten iPhone prüfen"), ADR-0018.

## Release

- Write `docs/release-notes/vX.Y.Z.md` first: German, by hand, from the user's point of view, with
  the section `## Beim Update beachten` ("Nichts." if there is nothing). Then run
  `./scripts/release.sh X.Y.Z`: it sets the four version places (`backend/filmlog/__init__.py`,
  `backend/pyproject.toml`, `frontend/package.json`, `frontend/package-lock.json`, ADR-0018) and
  `FALLBACK_VERSION` in `setup.sh`, commits "Release vX.Y.Z", tags and pushes.
- The tag starts `.github/workflows/release.yml`: checks (same as `ci.yml`), version check of all
  four places, image `ghcr.io/reschcloud/filmlog-v2` with tags `X.Y.Z`, `X.Y`, `X`, `latest`, and
  only then the GitHub release with the notes file as its body (the update check and `setup.sh`
  trust `releases/latest`).
- Changes to `compose.yaml`, `.env.example` or `setup.sh` that need action from operators go into
  "Beim Update beachten".

## Architecture decisions

ADRs live in [`docs/adr/`](docs/adr/README.md), template `docs/adr/template.md`.

- Write an ADR when there were real alternatives or the reason is not obvious from the code (in
  particular architecture, data model, auth, offline and field-UI decisions). Add it to the index in
  the same commit.
- Accepted ADRs are not rewritten. A changed decision gets a new ADR; the old one gets
  `Status: superseded by NNNN` (or the index notes the partial replacement). 0001–0036 are German,
  new ADRs English (ADR-0037).
- Read the ADRs that touch an area before changing it.
- Open device checks and undecided proposals are in `docs/backlog.md`; delete items when done.

## Conventions

- Language: identifiers English; code comments German (ADR-0042, new modules may be English);
  commit messages, this file, new ADRs, workflow files and `setup.sh` English; UI, error messages,
  README, release notes and `.env.example` German. The UI is German only for now (backlog).
- No Prettier/ESLint/formatter in the repository: TypeScript is strict through `tsc --noEmit` (part
  of `build`), Python through `ruff`.
<!-- REUSE-IgnoreStart -->
- Every new source file starts with
  `SPDX-FileCopyrightText: 2026 Michael Resch` and
  `SPDX-License-Identifier: EUPL-1.2`. Documentation (`*.md`), JSON, images, HTML entry pages and
  files without comment syntax are covered by `REUSE.toml`.
<!-- REUSE-IgnoreEnd -->
- New shipped third-party code (bundled library, font, data set) goes into
  `THIRD_PARTY_NOTICES.md` with version, license and location of the license text; the license
  text goes to `frontend/public/licenses/` (shown on the license page) and `LICENSES/`, the file
  into `REUSE.toml`.
- UI follows the shared design principles with Filmlog's field deviations (ADR-0040); new colors
  need a value for both themes.
- The browser loads nothing from third parties; the server fetches only what it needs and sends
  nothing that identifies the installation.
- Never commit `.env` or other secrets (API keys, tokens, passwords, private keys,
  certificates), files from `data/` or `backups/`, or real personal data. Personal data only
  when explicitly asked to; use made-up example data instead.
- Do not change behavior described in an accepted ADR without writing a new ADR.
