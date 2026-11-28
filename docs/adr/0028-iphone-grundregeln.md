# ADR-0028: iPhone-Grundregeln für Bedienung und Darstellung

- **Status:** Accepted
- **Datum:** 2026-11-28
- **Betrifft:** ADR-0023, ADR-0025, ADR-0026

## Kontext

Ein Usability-Audit mit WebKit (Safari-Engine) auf 375×667 und 393×852, jeweils hell und dunkel, zeigte
Fehler, die im Chromium-Test nicht auffielen: Systemselects und Datei-/Zahlenfelder wurden im Dunkel-Modus
dunkel auf heller Karte gerendert, Hover-Zustände blieben nach dem Tippen hängen, iOS legte ein graues
Tap-Rechteck über runde Flächen, und nach Chip-Auswahl oder Speichern öffnete sich ungefragt die Tastatur.

## Entscheidung

- **Hover nur für echte Zeiger:** Alle `:hover`-Regeln stehen in `@media (hover: hover)`. Neue Hover-Regeln
  ebenso.
- **Tap-Rückmeldung über `:active`** (kurze Abdunklung, Karten leicht skaliert) statt iOS-Tap-Highlight;
  `-webkit-tap-highlight-color: transparent`. `prefers-reduced-motion` schaltet die Bewegung ab.
- **Helle Karten tragen helle native Controls:** `.card`, `.quick-form`, `.save-bar` und Vorschlagslisten
  setzen `color-scheme: light`; nur die dunklen Filterleisten bleiben dunkel.
- **Eigene Selects:** `appearance: none` mit eigenem Pfeil passend zur Fläche; Zahlenfelder ohne Spinner,
  mit `inputmode="numeric"`.
- **Tastatur nur auf Absicht:** Auf Touch-Geräten (`pointer: coarse`) schließen Chip-Auswahl, Vorschlags-
  auswahl, Enter im Motivfeld und Speichern die Tastatur. Nur „Leeren“ fokussiert das Feld. Am Desktop
  bleibt der Fokus im Feld.
- **Mindestmaße:** Tapflächen ≥ 44 px, Eingaben ≥ 16 px Schrift (kein iOS-Zoom), Textkontrast ≥ 4,5:1.
- **`[hidden]` gewinnt immer** (`display: none !important`), damit Komponenten-Displayregeln versteckte
  Formulare nicht wieder einblenden.
- **Listen-Hierarchie:** Motiv ist die Hauptzeile; Kamera/Film/Nummer stehen klein darunter.

## Konsequenzen

- UI-Änderungen werden zusätzlich in WebKit mit iPhone-Profil in beiden Themes geprüft
  (Tapflächen, Kontrast, iOS-Zoom, native Controls, Verdeckung durch fixe Leisten).
- Hover-Effekte sind am iPhone nicht mehr sichtbar; Rückmeldung kommt ausschließlich über `:active`.
- Die Leaflet-Attribution bleibt klein; sie ist Lizenzpflicht und keine Bedienfläche.
