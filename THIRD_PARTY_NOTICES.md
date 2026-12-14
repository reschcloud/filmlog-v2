# Third-party notices

Filmlog itself is licensed under the EUPL-1.2 (see [LICENSE](LICENSE)). It ships the
following third-party components. Their license texts are in the listed locations, are part
of every image and are served by the running app under `/licenses/` (page "Lizenzen").

| Component | Version | License | License text |
|---|---|---|---|
| Leaflet (map library, bundled into the frontend) | 1.9.4 | BSD-2-Clause | `frontend/public/licenses/Leaflet-BSD-2-Clause.txt` |
| Workbox / workbox-window (service worker, PWA) | 7.4.1 | MIT | `frontend/public/licenses/Workbox-MIT.txt` |
| idb (IndexedDB helper in the service worker) | 7.1.1 | ISC | `frontend/public/licenses/idb-ISC.txt` |
| Material Design Icons (`@mdi/svg`, Pictogrammers; only the icons in `frontend/scripts/mdi_icons.py`, as SVG paths) | 7.4.47 | Apache-2.0 | `frontend/public/licenses/MDI-Apache-2.0.txt` |
| TMT Limkin (display font), © 2024 Gabriel Drozdov | – | OFL-1.1 | `frontend/public/licenses/TMT-Limkin-OFL.txt` |
| Nunito (text font), © 2014 The Nunito Project Authors | – | OFL-1.1 | `frontend/public/licenses/Nunito-OFL.txt` |

The machine-readable licensing of every file in the repository is in `REUSE.toml` and the
SPDX headers; the license texts are in `LICENSES/`.

## Fetched at runtime, not shipped

- **OpenStreetMap tiles** (© OpenStreetMap contributors, data under ODbL 1.0): the server
  fetches them for the stats map and caches them under `data/cache/tiles` (ADR-0041); the
  attribution is shown on the map. Off with `FILMLOG_MAP_TILES=false`.
- **ExifTool** is not part of the server image. The Windows client executable
  (`filmlog-client-windows-x86_64.exe`, built by the release workflow from the
  official ExifTool 13.68 Windows package) bundles ExifTool and its Perl runtime;
  the package's license files (`exiftool_files/LICENSE`,
  `exiftool_files/Licenses_Strawberry_Perl.zip`) are included inside the
  executable. The Python fallback `client/filmlog_client.py` expects a separately
  installed ExifTool (<https://exiftool.org>, Artistic License or GPL).

## Build and installed dependencies

Python packages (`backend/pyproject.toml`) and npm packages (`frontend/package-lock.json`)
are installed at build time; their license texts are part of the packages in the image.
They are under permissive licenses (among others MIT, BSD-2-Clause, BSD-3-Clause,
Apache-2.0, ISC, MPL-2.0, PSF-2.0, MIT-0, BlueOak-1.0.0), all compatible with the EUPL-1.2.
Build tools such as Vite, TypeScript, `caniuse-lite` (CC-BY-4.0) and `lightningcss`
(MPL-2.0) are not shipped as runtime code.
