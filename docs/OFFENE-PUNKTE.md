# Offene Punkte

Stand: 2026-11-29 (v2.7.10, ADR-0028 bis ADR-0030).
Erledigte Punkte werden gelöscht; größere Entscheidungen landen als ADR in `docs/adr/`.

## Am echten iPhone prüfen

Diese Punkte ließen sich in der WebKit-Simulation nicht verlässlich beurteilen.

- [ ] **i-Punkt in der Display-Schrift:** In großen Überschriften („Filme“, „Einstellungen“, „Objektive“)
      erschien der Punkt über dem „i“ im Test als kleiner Ring. Vermutlich ein Darstellungsfehler der
      Linux-Schriftausgabe (überlappende Konturen der Variable Font `TMT-LimkinVF`). Falls er auf iOS
      ebenfalls auftritt: Schriftdatei mit aufgelösten Überlappungen neu exportieren oder statische
      Schnitte verwenden.
- [ ] **Speicherleiste bei offener Tastatur:** In „Neue Aufnahme“ muss die fixe Speicherleiste über der
      Tastatur sitzen (`--keyboard-offset` aus `visualViewport`) und darf beim Scrollen nicht springen
      (seit ADR-0029 per `transform` und höchstens einmal pro Frame).
- [ ] **Aufnahme ohne Sprünge (ADR-0029):** Direkt nach dem Öffnen tippen, Details auf- und zuklappen:
      Nichts darf sich verschieben. Die Motiv-Vorschläge
      enden bei offener Tastatur über der Speicherleiste. Chips lassen sich seitlich wischen, ohne dass
      die Seite mitscrollt.
- [ ] **„Neuer Film“ auf dem Handy (ADR-0030):** In den Notizen und Schnellformularen tippen, Tastatur öffnen
      und schließen und bis zum Ende scrollen. „Film anlegen“ bleibt im Formularfluss und springt nicht
      durch nachgeladene Filmdaten oder Fehler.
- [ ] **Tastaturverhalten:** Nach Chip-Auswahl, Vorschlagswahl, „Fertig“ und Speichern soll die Tastatur
      geschlossen sein; „Leeren“ öffnet sie bewusst (ADR-0028).
- [ ] **Tap-Rückmeldung:** kurze Abdunklung beim Antippen sichtbar, kein graues Rechteck, kein hängender
      Hover-Zustand.
- [ ] **Dunkel-/Auto-Modus:** Auswahllisten, Datum/Uhrzeit, Datei-Auswahl und Systempicker auf hellen Karten
      hell und lesbar.
- [ ] **Untere Navigation in Safari und als installierte PWA:** Abstand zum Home-Indikator (v2.7.2) in
      beiden Varianten angenehm.

## Bekannt und bewusst so

- **Leaflet-Attribution** auf der Stats-Karte ist klein (12 px, kleine Tapfläche). Sie ist Lizenzpflicht von
  OpenStreetMap und keine Bedienfläche.
- **401 beim ersten Laden** ist die Sitzungsprüfung vor dem Login und kein Fehler.
- **„Choose File“** erscheint nur im englischsprachigen Testbrowser; iOS zeigt den deutschen Systemtext.
