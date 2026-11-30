# Offene Punkte

Stand: 2026-11-30 (v2.8.1, ADR-0028 bis ADR-0033).
Erledigte Punkte werden gelöscht; größere Entscheidungen landen als ADR in `docs/adr/`.

## Am echten iPhone prüfen

Diese Punkte ließen sich in der WebKit-Simulation nicht verlässlich beurteilen.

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
      vertikales Scrollen darf dabei nicht blockiert werden.
- [ ] **Untere Navigation in Safari und als installierte PWA:** Abstand zum Home-Indikator (v2.7.2) in
      beiden Varianten angenehm.
- [ ] **Hintergrund-Sync:** Während des Lesens von „Zuletzt“ eine Offline-Aufnahme senden lassen; die Seite
      darf nicht nach oben springen.

## Bekannt und bewusst so

- **Leaflet-Attribution** auf der Stats-Karte ist klein (12 px, kleine Tapfläche). Sie ist Lizenzpflicht von
  OpenStreetMap und keine Bedienfläche.
- **401 beim ersten Laden** ist die Sitzungsprüfung vor dem Login und kein Fehler.
- **„Choose File“** erscheint nur im englischsprachigen Testbrowser; iOS zeigt den deutschen Systemtext.
- **Kein Pull-to-Refresh:** bewusst abgeschaltet, damit der Gummiband-Effekt keine festen Flächen verschiebt.

## Noch offen (aus der App-Prüfung v2.7.11)

- **Ladezustände kürzen die Seite:** `setLoading` in Stats, „Zuletzt“ und Suche ersetzt den Inhalt durch
  eine Zeile; danach ist die Scrollposition weg. Lösung: Höhe reservieren oder Anker wiederherstellen.
- **„Mehr anzeigen“ geht beim Hintergrund-Sync verloren:** Die Ansicht wird neu geladen (jetzt mit
  Scrollposition), die nachgeladenen Seiten fehlen aber.
- **Katalog ohne Entwürfe:** Beim Archivieren/Löschen mit offenem Formular gehen ungespeicherte Eingaben
  verloren; es gibt keine Rückfrage.
- **Import liest Dateien erneut:** Der echte Import verwendet die Datei-Auswahl ein zweites Mal; wurde sie
  zwischendurch geändert, weicht er von der Vorschau ab.
- **Service-Worker-Update:** `skipWaiting` kann die Seite mitten in der Aufnahme neu laden. Entwürfe retten
  die Eingabe, ein laufender Request geht verloren.
- **Film löschen** steht in der Lesezeile des Filmdetails, obwohl ADR-0024 es im Bearbeiten-Formular verlangt.
- **Formularfehler in Katalog und Einstellungen** erscheinen weiterhin oben im Formular und scrollen dorthin
  (`showError`); im Aufnahme- und Filmformular sind es bereits Toasts.

## Ideen für später

- **Update-Hinweis in der App:** Wenn auf GitHub ein neuer Release-Tag verfügbar ist, soll die App
  unaufdringlich darauf hinweisen (z. B. unter „Mehr“ oder „Einstellungen“). Nicht im Feld den Kernprozess
  stören; im manuellen Offline-Modus nicht prüfen.
