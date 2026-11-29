# ADR-0029: Aufnahme ohne Layout-Sprünge

- **Status:** Accepted
- **Datum:** 2026-11-29
- **Betrifft:** ADR-0001, ADR-0028

## Kontext

In „Neue Aufnahme“ verschob sich das Formular mehrfach, während man es bediente: Die Chips mit den letzten
Motiven erschienen erst nach einer Server-Antwort und verschwanden beim ersten getippten Zeichen wieder.
Ortsvorschläge und GPS-Status kamen verzögert und brachen um. Die Details-Zusammenfassung wuchs mit jedem
nachgeladenen Wert um eine Zeile. Der Hinweis „Film voll“ machte die fixe Speicherleiste höher, und
Fehlermeldungen wurden oben ins Formular eingefügt und nach 8 s wieder entfernt. Am iPhone trifft man
dadurch leicht das falsche Ziel.

## Entscheidung

- **Fester Platz für Nachgeladenes:** Was nach dem ersten Rendern eintrifft oder umschaltet, hat von Anfang
  an seinen Platz und ändert nur seinen Inhalt. Chip-Zeilen sind einzeilig und horizontal scrollbar;
  ausgeblendet wird per `visibility`, nicht per `hidden`/`display`.
- **GPS-Status und Ortsvorschläge teilen sich eine Zeile.**
- **Details-Zusammenfassung** nur im zugeklappten Zustand und höchstens zweizeilig.
- **Speicherleiste mit konstanter Höhe:** Nächste Bildnummer und „Bonus“ stehen in einem Feld fester Breite
  neben dem Zähler. Die Leiste folgt der Tastatur per `transform`.
- **Meldungen als Toast über der Leiste**, nie im Formularfluss. Speicher-Toasts ersetzen sich gegenseitig,
  statt sich zu stapeln.
- **Lokaler Stand zuerst:** Vorschläge (Objektiv, Zeit, Blende, letzte Motive) kommen sofort aus dem Cache
  und werden danach vom Server aufgefrischt. Liegt ein lokaler Stand vor, wartet die Ansicht nur 3 s auf den
  Server.

## Konsequenzen

- Bei einem neuen Film ohne Motive bleibt eine leere Zeile von 44 px stehen.
- Lange Motive und Ortsnamen werden in den Chips gekürzt (Ellipse).
- Neue Elemente in der Aufnahme müssen diese Regel einhalten; geprüft wird am iPhone durch Tippen während
  des Ladens und beim Speichern mehrerer Aufnahmen hintereinander.

## Alternativen

- **Platz nur reservieren, wenn Motive existieren:** führt beim ersten Laden trotzdem zu einem Sprung.
- **Chips beim Tippen sichtbar lassen:** Die Vorschlagsliste überlagert sie ohnehin; ein Tap ersetzt dann
  unerwartet den getippten Text.
