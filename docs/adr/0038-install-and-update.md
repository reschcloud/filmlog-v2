# 0038 – Install and update with the shared setup.sh contract

- Status: accepted
- Date: 2026-12-11
- Supersedes in part: ADR-0011 (container port, image tags, `pull_policy`, compose file),
  ADR-0036 (`./setup.sh password`)

## Context

Filmlog was installed from a git checkout: `setup.sh` (bash) ran `git pull`, pulled the
moving tag `ghcr.io/reschcloud/filmlog:2` with `pull_policy: missing` and restarted. That
needs git on the server, hides which version runs, offers no rollback and differs from the
other reschcloud apps. The project standard 1.0 (section 3) defines one contract for all
Docker apps.

## Decision

Filmlog follows the contract in STANDARD.md, section 3:

- Install with `curl -fsSL https://raw.githubusercontent.com/reschcloud/filmlog-v2/main/setup.sh | sh`;
  then `./setup.sh update | rollback | status | backup | uninstall` in the installation folder.
  `setup.sh` is the template script; only the configuration section at the top is
  Filmlog-specific, plus `uninstall`, which the template does not have yet.
- No git on the server. The image is `ghcr.io/reschcloud/filmlog-v2:X.Y.Z`, pinned as
  `FILMLOG_VERSION` in `.env`. `release.yml` publishes the tags `X.Y.Z`, `X.Y`, `X` and
  `latest` and creates the GitHub release only after the image exists. The old image name
  `ghcr.io/reschcloud/filmlog` gets no new versions.
- `compose.yaml` (project name `filmlog-v2`) with the service `app`, data under `./data`,
  healthcheck on `/healthz`. Local changes go into `compose.override.yaml`.
- The app listens on port **8000 inside the container**, as the standard asks.
  `FILMLOG_PORT` (default **8001**) is the published port, so reverse proxy configurations
  keep working. `FILMLOG_BIND` defaults to `127.0.0.1`.
- Filmlog hooks:
  - install sets `PUID`/`PGID` to the calling user (the entrypoint keeps fixing `/data`,
    ADR-0011),
  - asks for the sign-in password or keeps the generated one and shows it once at the end,
  - asks whether a HTTPS reverse proxy is used (`FILMLOG_SECURE_COOKIES`);
  - after an update it warns if `FILMLOG_ADMIN_PASSWORD` is unusable.
- **Deviation:** the standard shows a one-time admin password and does not store it in
  `.env`. Filmlog keeps the password in `.env` as its single source (ADR-0036); `setup.sh`
  generates it like every other `change-me` secret. Changing it: edit `.env`, then
  `docker compose up -d` (there is no `./setup.sh password` any more).
- Backups are the template's tar archives of `data/`, `.env` and `compose.yaml`, taken with
  the container stopped; that is consistent for SQLite.

## Consequences

- `compose.yaml`, `.env.example` and `setup.sh` are part of every release and must work for
  upgrades from older releases; changes that need action go into "Beim Update beachten".
- Installations from a git checkout must move once to an installation folder (release
  notes v2.12.0). `setup.sh` refuses to update a checkout.
- The dev server stays on port 8000 on the host; it no longer clashes with anything because
  the container's 8000 is not published.

## Alternatives considered

- **Keep the git-based `setup.sh` and the `:2` tag** – no pinned version, no rollback, and a
  second install procedure next to the other apps.
- **Keep the image name `filmlog`** – the standard derives it from the repository; a
  transition period publishing both names was not wanted.
