# ADR-0032: Filmliste öffnet Details, Startseite bleibt Aufnahme

- **Status:** Accepted
- **Datum:** 2026-11-29
- **Ersetzt:** ADR-0001 (nur für die Filmliste)

## Kontext

Die Filmliste dient dem Nachschlagen und Verwalten: Status prüfen, Filmangaben ändern, Aufnahmen ansehen.
Ein Tap auf eine offene Zeile startete bisher direkt die Aufnahme, obwohl das meist nicht die Absicht war.
Gleichzeitig belegte eine eigene Aktion „Details“ in jeder offenen Zeile Platz und wiederholte das Ziel der
Zeile. Auf der Startseite ist der direkte Weg in die Aufnahme dagegen weiterhin der Kernprozess im Feld.

## Entscheidung

- **Startseite:** Ein Tap auf eine offene Filmkarte öffnet weiterhin `#neue-aufnahme/{nummer}` (ADR-0001
  gilt dort unverändert).
- **Filmliste:** Ein Tap auf eine Zeile öffnet immer `#film/{nummer}`. Die Aktion „Details“ entfällt.
- **Voller Film auf der Startseite:** Erreicht ein Film seine Kapazität (`frame_count` plus wartende
  Offline-Aufnahmen), zeigt die Karte zusätzlich „Abschließen“. Der Tap fragt wie in der Filmliste nach
  und setzt den Status auf `abgeschlossen`; danach wird die Startseite neu geladen.
- **Abschnitt „Zu entwickeln“** bekommt eine eigene Überschrift wie „Offene Filme“ und „Zuletzt“. Die Karte
  darunter zeigt nur noch die Aufteilung nach Filmtyp und die Anzahl.

## Konsequenzen

- Aus der Filmliste führt der Weg in die Aufnahme über die Detailseite („+ Aufnahme“). Das ist ein Tap mehr,
  dafür öffnet kein versehentlicher Tap mehr den Aufnahmemodus.
- Statuswechsel bleiben in der Filmliste und auf der Detailseite verfügbar; „Abschließen“ kommt für volle
  Filme zusätzlich auf die Startseite.
- Karten und Zeilen haben wieder genau ein Ziel; die doppelte „Details“-Aktion entfällt.

## Alternativen

- **„Details“-Link behalten:** redundant, sobald die ganze Zeile die Details öffnet.
- **Aufnahme-Button pro Zeile:** mehr Bedienelemente und kleinere Ziele in einer Liste, die vor allem gelesen wird.
- **Vollen Film automatisch abschließen:** würde den Status ohne Bestätigung ändern; verworfen.
