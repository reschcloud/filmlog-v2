# ADR-0031: Aufnahme im Formularfluss, ohne Filmauswahl

- **Status:** Accepted
- **Datum:** 2026-11-29
- **Ersetzt:** ADR-0029 (Abschnitt „Speicherleiste“)
- **Ergänzt:** ADR-0015, ADR-0022

## Kontext

Die Speicherleiste der Aufnahme war `position: fixed` und wurde per `transform` an die Bildschirmtastatur
gehängt. Am oberen Seitenende verschob ein Zug nach unten (Gummiband/Overscroll) die Leiste nach oben; beim
Öffnen und Schließen der Tastatur sowie beim Scrollen wirkte sie wie ein eigenes, schwebendes Element.
Zusätzlich wiederholte die Auswahl „Kamera / Film“ nur den Film aus der Adresse, und die Zeile
„Datum/Uhrzeit · ändern“ öffnete dieselben Details wie die Zeile „Details“ darunter. Das Motivfeld war
ein einzeiliges `textarea`, dessen Text nicht mittig saß; die Vorschlagsliste war größer als nötig.

## Entscheidung

- **Film aus der Adresse:** `#neue-aufnahme/<nummer>` bestimmt den Film. Es gibt kein Auswahlfeld mehr.
  Eine Zeile über dem Formular zeigt Kamera, Filmstock und Nummer. Fehlt die Nummer und sind mehrere Filme
  offen, erscheint eine Auswahlliste als eigene Ansicht; bei genau einem offenen Film wird dieser genommen.
- **Speicherleiste im Formularfluss:** Zähler, Bildnummer und „Aufnahme speichern“ stehen am Ende des
  Formulars. Keine `position: fixed`, kein `sticky`, kein `--keyboard-offset`, keine Safe-Area-Polsterung.
  Nur Toasts weichen der Tastatur aus.
- **Eine Detailzeile:** Die Zusammenfassung „Details“ enthält Datum/Uhrzeit und die gesetzten Werte und hat
  eine feste Höhe für zwei Zeilen. Der separate „ändern“-Button entfällt. Fehlt Datum oder Uhrzeit beim
  Speichern, öffnen sich die Details und das Datumsfeld wird sichtbar gemacht.
- **Motiv einzeilig:** `<input type="text">` statt `textarea`; `Enter`/„Fertig“ schließt nur die Tastatur.
  Die Vorschlagsliste zeigt höchstens vier Zeilen à 44 px und wird beim Scrollen neu begrenzt.
- **App-weit gleichartig:** Auf Touch-Geräten wird kein Feld automatisch fokussiert, Hintergrund-Sync hält
  die Scrollposition, Pull-to-Refresh ist abgeschaltet (`overscroll-behavior-y: contain`).
- **Bearbeiten und Einfügen im Filmdetail** folgen demselben Aufbau: einzeiliges Motiv, einklappbare Details
  in derselben Reihenfolge, Speichern im Formularfluss. „Aufnahme löschen“ ist eine Textaktion in Rot und
  steht getrennt von „Speichern“.

## Konsequenzen

- Auf sehr kurzen Bildschirmen oder bei geöffneten Details muss zum Speichern gescrollt werden. Das ist
  gewollt: Der Button bleibt an derselben Stelle im Dokument und springt nie.
- Datum und Uhrzeit sind ohne Aufklappen sichtbar; Objektiv, Zeit, Blende, Blitz und Ort stehen dort ebenfalls.
- Serien mit mehreren Bildern desselben Motivs nutzen weiterhin den Zähler neben dem Speichern-Button.
- Neue Elemente im Aufnahmeformular gehören in den Fluss. Feste Leisten brauchen eine neue ADR.

## Alternativen

- **`position: sticky; bottom: 0`:** bleibt an den unteren Viewport-Rand gebunden und löst das Problem nur
  teilweise.
- **Fixe Leiste mit größerem Tastatur-Versatz:** weiterhin abhängig von `visualViewport`, Overscroll und
  Safari-Werkzeugleiste.
- **Auswahlfeld behalten:** redundant zum Einstieg über den Film und kostet auf jedem Gerät eine Zeile.
