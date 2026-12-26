# Backlog

Offene Punkte und Ideen. Erledigtes wird gelöscht (die Release Notes halten es fest); Entscheidungen
kommen in eine ADR. Ersetzt `PLAN.md` (umgesetzt, siehe Git-Historie) und `docs/OFFENE-PUNKTE.md`.

## Als Nächstes

- [ ] **Dringend: Datenverlust beim Rollback (`setup.sh`):** Bricht ein Backup ab (Stromausfall), bleibt ein
      unvollständiges `pre-update-*.tar.gz` liegen. `./setup.sh rollback` nimmt es, löscht zuerst `data/` und
      scheitert dann beim Entpacken. `tar_backup` und `tar_restore` aus dem project-template (Standard 1.10)
      übernehmen.
- [ ] **`.env` kann leer werden (`setup.sh`):** `env_set` leert die Datei vor dem Schreiben; bei voller Platte oder
      Stromausfall bleibt sie leer. `env_set` aus dem project-template übernehmen.
- [ ] **Zuerst aufräumen (Standard 1.10, Abschnitt 3):** alte Backups und alte eigene Images vor dem Update löschen
      und den freien Platz prüfen: `check_backup_space`, `prune_backups`, `remove_old_images`, `enough_space` und
      den Block in `cmd_update` übernehmen.
- [ ] **Erste Installation nach dem Standard prüfen (ADR-0038):** Nach dem ersten Release mit `release.yml`
      auf einem frischen Server `curl … | sh`, `./setup.sh update`, `rollback`, `backup` und `uninstall`
      einmal durchspielen; den Umzug einer alten Git-Installation nach den Release Notes v2.12.0 nachvollziehen.
- [ ] **GitHub-Einstellungen einschalten:** `./scripts/github-settings.sh` (braucht `gh` mit Admin-Rechten),
      danach `--check`.
- [ ] **`uninstall` ins project-template übernehmen:** `cmd_uninstall` in `setup.sh` ist generisch gebaut;
      dort fehlt es noch (CHANGELOG des Standards, „Unreleased“).

## Am echten iPhone prüfen

- [ ] **MDI-Icons (ADR-0043):** Sitzen Chevron (Details, Statistik, Katalog), Stepper −/+, Häkchen der
      Checkboxen, Schließen-Kreuz, Pin und Wolke der wartenden Aufnahme mittig und in beiden Themes
      gut sichtbar?
- [ ] **Login nur mit Passwort (ADR-0051):** Schlägt Strongbox (bzw. der iOS-Schlüsselbund) auf der
      Login-Seite in Safari und in der installierten PWA das Passwort vor und bietet nach einer Änderung an, den
      Eintrag zu aktualisieren?
- [ ] **i-Punkt in der Display-Schrift:** In großen Überschriften („Filme“, „Einstellungen“, „Objektive“)
      erschien der Punkt über dem „i“ im Test als kleiner Ring. Vermutlich ein Darstellungsfehler der
      Linux-Schriftausgabe (überlappende Konturen der Variable Font `TMT-LimkinVF`). Falls er auf iOS
      ebenfalls auftritt: Schriftdatei mit aufgelösten Überlappungen neu exportieren oder statische
      Schnitte verwenden.
- [ ] **Aufnahme im Formularfluss (ADR-0031):** Am oberen Rand nach unten ziehen, Tastatur öffnen und
      schließen, Details auf- und zuklappen, scrollen: Die Speicherleiste muss an ihrer Dokumentposition
      bleiben. Auf kurzen Geräten prüfen, ob sie ohne Scrollen erreichbar ist.
- [ ] **Aufnahme ohne Sprünge (ADR-0029):** Direkt nach dem Öffnen tippen, Details auf- und zuklappen:
      Nichts darf sich verschieben. Die Motiv-Vorschläge enden über dem unteren Rand bzw. der Tastatur.
      Chips lassen sich seitlich wischen, ohne dass die Seite mitscrollt.
- [ ] **Tastaturverhalten:** Nach Chip-Auswahl, Vorschlagswahl, „Fertig“ und Speichern soll die Tastatur
      geschlossen sein; „Leeren“ öffnet sie bewusst (ADR-0028). „Return“ im Ortsfeld darf keine Aufnahme
      speichern.
- [ ] **Tap-Rückmeldung:** kurze Abdunklung beim Antippen sichtbar, kein graues Rechteck, kein hängender
      Hover-Zustand.
- [ ] **Dunkel-/Auto-Modus:** Auswahllisten, Datum/Uhrzeit, Datei-Auswahl und Systempicker auf hellen Karten
      hell und lesbar.
- [ ] **Verbindungsindikator (ADR-0033):** Tap-Fläche im Header, Farben in Dunkel/Hell und das Verhalten bei
      Netzwechsel (WLAN an/aus, Flugmodus, Server kurz weg) auf einem echten iPhone prüfen.
- [ ] **Toasts (v2.8.1):** ×-Trefferfläche und Wischgeste nach links/rechts auf einem echten iPhone prüfen;
      vertikales Scrollen darf dabei nicht blockiert werden. Nach dem Speichern muss „Rückgängig“ als eigene
      Zeile unter dem Text stehen (ADR-0044), das Kreuz rechts daneben.
- [ ] **Kompakte Detailzeile (ADR-0044):** Zugeklappt nur die Chips der gesetzten Werte; Wischen in der
      Zeile darf die Details nicht versehentlich öffnen; fehlendes GPS als roter Pin sofort erkennbar.
- [ ] **Update-Hinweis und verzögertes PWA-Update (ADR-0034):** Auf dem iPhone prüfen, dass ein neuer
      Service Worker nicht während der Aufnahme neu lädt und der Hinweis unter „Mehr“ erscheint.
- [ ] **Untere Navigation in Safari und als installierte PWA:** Abstand zum Home-Indikator (v2.7.2) in
      beiden Varianten angenehm.
- [ ] **Hintergrund-Sync:** Während des Lesens von „Zuletzt“ eine Offline-Aufnahme senden lassen; die Seite
      darf nicht nach oben springen.
- [ ] **Stats-Karte über den Server (ADR-0041):** Kacheln laden beim Zoomen zügig; mit
      `FILMLOG_MAP_TILES=false` zeigt die Karte nur die Punkte.

## Später (Abweichungen vom reschcloud-Standard, ADR-0042)

- [ ] **GUI für den Filmlog-Client:** Die Windows-EXE um eine einfache Desktop-Oberfläche statt der
      Konsolenabfragen erweitern (Filmauswahl, Aufnahmeliste, Bildordner, Zuordnung mit Fortschritt/Log,
      Status setzen). Vor der Umsetzung die Client-Logik von der Ein-/Ausgabe trennen und entscheiden:
      Tkinter (stdlib, kleine EXE) oder Qt/PySide6 (größere EXE, modernere Oberfläche); der Python-Fallback
      bleibt CLI.
- [ ] **UI auf Deutsch und Englisch:** Wörterbücher für alle Ansichten, Sprache nach Browser, Umschalter in
      den Einstellungen, Test auf gleiche Schlüssel (DESIGN.md, Abschnitt 8).
- [ ] **Code-Kommentare auf Englisch:** beim nächsten größeren Umbau eines Moduls übersetzen, nicht
      verstreut einzeln.
- [ ] **Design-Tokens nach DESIGN.md:** Filmlog hat eigene Tokens und eine Schriftgrößenskala für das Feld
      (ADR-0022, ADR-0030); eine Angleichung bräuchte eine eigene ADR.

## Bekannt und bewusst so

- **Leaflet-Attribution** auf der Stats-Karte ist klein (12 px, kleine Tapfläche). Sie ist Lizenzpflicht von
  OpenStreetMap und keine Bedienfläche; der Link öffnet in einem neuen Tab.
- **401 beim ersten Laden** ist die Sitzungsprüfung vor dem Login und kein Fehler.
- **„Choose File“** erscheint nur im englischsprachigen Testbrowser; iOS zeigt den deutschen Systemtext.
- **Kein Pull-to-Refresh:** bewusst abgeschaltet, damit der Gummiband-Effekt keine festen Flächen verschiebt.
