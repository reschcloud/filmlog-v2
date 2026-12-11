# 0041 – Map tiles through the server; the browser loads nothing from third parties

- Status: accepted
- Date: 2026-12-11

## Context

The stats map (Leaflet) loaded its background tiles directly from
`tile.openstreetmap.org`. Every tile request told OpenStreetMap the user's IP address and
which area they looked at. The project standard 1.0 (section 11) says: the browser loads
content only from the app; the server may fetch public data with requests that contain only
what is needed; every fetch can be switched off.

## Decision

- Leaflet asks `/api/v2/tiles/{z}/{x}/{y}.png` (signed in only). The server fetches the tile
  from `tile.openstreetmap.org` with `User-Agent: filmlog-v2/<version> (+repo URL)` as the
  OSM tile usage policy requires, and nothing else.
- Tiles are cached under `<data>/cache/tiles` for 30 days (OSM asks for at least 7); a
  stale tile is served when OpenStreetMap is unreachable. The browser may cache a tile for
  7 days (`Cache-Control: private`).
- `FILMLOG_MAP_TILES=false` switches the fetches off; the map then shows only the points,
  without a background.
- Coordinates are validated (zoom 0–19, x/y within the zoom level); only PNG answers up to
  1 MiB are stored.
- The attribution stays on the map; its link opens in a new tab.

## Consequences

- OpenStreetMap sees the server's address instead of the user's, and only for tiles that are
  not cached yet.
- `data/cache/tiles` grows with the areas viewed (a few MB for a typical use); it is part of
  backups and can be deleted at any time.
- Without the internet the map shows cached areas only.

## Alternatives considered

- **Ship map data with the app** (as ladefalke does with a base map) – a usable street-level
  map would be far too large for a phone app.
- **Keep loading tiles in the browser** – contradicts the standard's network rule.
