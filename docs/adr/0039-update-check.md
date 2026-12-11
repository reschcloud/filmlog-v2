# 0039 – Update check on the server

- Status: accepted
- Date: 2026-12-11
- Supersedes in part: ADR-0034 (where and how the release hint is fetched)

## Context

Since ADR-0034 the browser asked `api.github.com` for the latest release, at most once a
day per browser. The project standard 1.0 (sections 4 and 11) wants server apps to check on
the server, an off switch in `.env`, and the browser to load nothing from third parties.

## Decision

Filmlog follows STANDARD.md, section 4 (implementation: `backend/filmlog/updatecheck.py`,
adapted from the template's `snippets/update-check/updatecheck.py`):

- The server asks `https://api.github.com/repos/reschcloud/filmlog-v2/releases/latest` once
  at startup and then at most once every 24 hours, timeout 5 s; offline it stays silent and
  keeps the last result. It sends nothing except the standard headers and
  `User-Agent: filmlog-v2/<version>`.
- Off switch: `FILMLOG_UPDATE_CHECK=false` stops the automatic check. "Jetzt auf Updates
  prüfen" in the settings asks once on explicit request, also when the switch is off.
- The browser asks only the server: `GET /api/v2/system` (version, update state, map
  setting) and `POST /api/v2/system/update-check`.
- The installed version is shown in the settings, with the update state next to it. A newer
  release shows the hint under "Mehr" (ADR-0034) and in the settings, with a link to the
  release notes and the command `./setup.sh update`. The hint can be dismissed per version;
  "check now" shows it again.
- Development builds (version not `X.Y.Z`) do not check. Nothing is installed automatically.
- Deferred PWA reloads stay as decided in ADR-0034.

## Consequences

- The release workflow must publish the GitHub release only after the image exists
  (ADR-0038); otherwise the hint could point to an image that is not there yet.
- Without a server connection the browser shows no hint; that is acceptable for an
  information that is not part of the field workflow.

## Alternatives considered

- **Keep the check in the browser** – contradicts the standard's network rule and needs a
  request per browser instead of one per server.
