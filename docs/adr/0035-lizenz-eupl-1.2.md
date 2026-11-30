# ADR-0035: Lizenzwechsel zu EUPL-1.2

- **Status:** Accepted
- **Datum:** 2026-11-30

## Kontext

Filmlog stand unter GPL-3.0-or-later. Das Projekt ist ein europäisches Einzelentwickler-Projekt
und soll unter einer europäischen, copyleftigen Lizenz stehen, die mit den übrigen freien
Lizenzen im Umfeld kompatibel ist. Die Rechte liegen beim Autor; es gibt keine externen
Code-Beiträge, die einer Umstellung entgegenstehen.

## Entscheidung

- **Projektlizenz:** Filmlog steht ab Version 2.10.0 unter der **European Union Public Licence
  v. 1.2 (EUPL-1.2)**. Der vollständige Text liegt in `COPYING`.
- **Ältere Versionen:** Für bereits veröffentlichte Versionen bleibt die damalige Lizenz
  (GPL-3.0-or-later) maßgeblich; die Umstellung wirkt nicht rückwirkend.
- **Metadaten:** Die Lizenz steht in `backend/pyproject.toml`, `frontend/package.json` und im
  Docker-Label `org.opencontainers.image.licenses`. README, Frontend- und Client-README verweisen
  auf `COPYING`.
- **Drittkomponenten:** `THIRD-PARTY-NOTICES.md` dokumentiert die Laufzeit- und Build-Abhängigkeiten.
  Die Lizenztexte der mitgelieferten Fonts (TMT Limkin, Nunito), von Leaflet, Workbox und idb
  liegen unter `frontend/public/licenses/` und werden mit der App ausgeliefert. In der App führt
  „Mehr → Lizenzen“ auf `/licenses.html`.
- **ExifTool:** Wird nicht mitgeliefert; der optionale Client verlangt eine separate Installation.
- **Kompatibilität:** EUPL-1.2 ist unter anderem mit GPLv2, GPLv3, AGPLv3, MPL-2.0, LGPL und
  CC-BY-SA 3.0 kompatibel. Die geprüften Python- und npm-Abhängigkeiten stehen unter permissiven
  Lizenzen (MIT, BSD, Apache-2.0, ISC, MPL-2.0, PSF-2.0, MIT-0, BlueOak-1.0.0); reine
  Build-Werkzeuge werden nicht als Laufzeitcode ausgeliefert.

## Konsequenzen

- Weiterverbreitung und Änderungen müssen die Bedingungen der EUPL-1.2 erfüllen, insbesondere die
  Bereitstellung des Quellcodes.
- Die Lizenztexte der mitgelieferten Drittkomponenten sind jetzt Teil des Builds und offline
  erreichbar; die Attribution für OpenStreetMap bleibt auf der Karte.
- Wer eine ältere Version nutzt, bleibt an deren GPL-3.0-or-later-Bedingungen gebunden.

## Alternativen

- **GPL-3.0-or-later behalten:** verworfen; die gewünschte europäische, explizit kompatible
  Copyleft-Lizenz ist EUPL-1.2.
- **MIT/Apache-2.0:** verworfen; das Projekt soll copyleft bleiben.
- **Lizenz nur im README nennen:** verworfen; Metadaten, Docker-Label und mitgelieferte
  Drittlizenztexte müssen zusammenpassen.
