# ADR-0030: Kompaktes Handy-Layout und Rückkehr nach dem Speichern

- **Status:** Accepted
- **Datum:** 2026-11-29
- **Ergänzt:** ADR-0015, ADR-0029

## Kontext

Auf kleinen Displays verbrauchen große Abstände viel Platz. Beim Anlegen eines Films soll die Position der
Speicheraktion nicht von der Bildschirmtastatur, nachgeladenen Hinweisen oder Fehlermeldungen abhängen.

## Entscheidung

- Unter 700 px: rundere, kräftige Typografie (lokal eingebundenes Nunito), engere Karten und Formularzeilen.
  Die Farbpalette in Hell und Dunkel bleibt bestehen. Eingaben behalten mindestens 16 px Schriftgröße,
  zentrale Touch-Ziele mindestens 44 px Höhe.
- **Neuer Film:** „Film anlegen“ bleibt Teil des scrollenden Formulars, nicht Teil einer fixierten Leiste.
  Der Filmtyp hat eine reservierte Zeile, Fehler erscheinen als Toast ohne erzwungenen Scrollsprung.
- **Neue Aufnahme:** Nach erfolgreichem Speichern auf dem Server oder in der Offline-Warteschlange geht es
  zurück zu „Start“. Der Entwurf wird gelöscht, „Rückgängig“ bleibt als Toast verfügbar. Bei Fehlern bleibt
  die Aufnahmeansicht offen. Der Einstieg über einen offenen Film bleibt unverändert.

## Konsequenzen

Auf kurzen Bildschirmen oder bei geöffneten Zusatzformularen kann Scrollen zum Film-Speicherbutton nötig
sein. Die eigene Speicherleiste der Aufnahme bleibt erhalten; für mehrere Bilder desselben Motivs gibt es
weiterhin den Mengenzähler.
