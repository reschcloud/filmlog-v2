# Drittkomponenten und Lizenzen

Filmlog selbst steht unter der **European Union Public Licence v. 1.2 (EUPL-1.2)**.
Der vollständige Lizenztext liegt in [`COPYING`](COPYING) und wird mit der App unter
`/licenses/EUPL-1.2.txt` ausgeliefert.

Die folgenden Komponenten sind Teil der ausgelieferten Anwendung oder werden mit ihr verteilt.
Die vollständigen Lizenztexte liegen unter `frontend/public/licenses/` und sind in der laufenden
App unter `/licenses/` erreichbar.

## Laufzeit und mitgelieferte Inhalte

| Komponente | Lizenz | Hinweis |
|---|---|---|
| Leaflet 1.9.4 | BSD-2-Clause | Kartenbibliothek; Attribution auf der Stats-Karte. |
| Workbox / workbox-window 7.x | MIT | Service Worker und PWA-Unterstützung. |
| idb 7.x | ISC | IndexedDB-Hilfe im Service Worker. |
| TMT Limkin | SIL OFL 1.1 | Display-Schrift, Copyright (c) 2024 Gabriel Drozdov. |
| Nunito | SIL OFL 1.1 | Schrift, Copyright 2014 The Nunito Project Authors. |
| OpenStreetMap-Kacheln | ODbL 1.0 | Kartenmaterial; Attribution auf der Stats-Karte. |

Die Lizenztexte:

- `frontend/public/licenses/Leaflet-BSD-2-Clause.txt`
- `frontend/public/licenses/Workbox-MIT.txt`
- `frontend/public/licenses/idb-ISC.txt`
- `frontend/public/licenses/TMT-Limkin-OFL.txt`
- `frontend/public/licenses/Nunito-OFL.txt`

## Nicht mitgeliefert

**ExifTool** wird nicht mit Filmlog verteilt. Der optionale Client
`client/filmlog_exif_writer.py` erwartet eine separat installierte ExifTool-Version
(siehe [exiftool.org](https://exiftool.org)); dort gelten die Bedingungen von ExifTool
(Artistic License bzw. GPL).

## Build- und Entwicklungsabhängigkeiten

Die Python- und npm-Abhängigkeiten sind unter permissiven Lizenzen verfügbar (u. a. MIT,
BSD-2-Clause, BSD-3-Clause, Apache-2.0, ISC, MPL-2.0, PSF-2.0, MIT-0, BlueOak-1.0.0).
Sie sind mit der EUPL-1.2 kompatibel. Reine Build-Werkzeuge (z. B. Vite, TypeScript,
`caniuse-lite` unter CC-BY-4.0, `lightningcss` unter MPL-2.0) werden nicht als Laufzeitcode
ausgeliefert; ihre Lizenztexte liegen in den jeweiligen Paketen.
