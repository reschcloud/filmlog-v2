# Filmlog-Client

Teil von Filmlog, lizenziert unter der EUPL-1.2 (siehe `../LICENSE`). ExifTool selbst wird nicht
mitgeliefert und muss separat installiert werden.

Interaktives Kommandozeilen-Skript (kein GUI nötig, läuft unter Windows,
macOS und Linux): liest einen abgeschlossenen Film aus
[Filmlog](../filmlog) und schreibt die Daten jeder einzelnen Aufnahme per
[ExifTool](https://exiftool.org) individuell in die passende gescannte
Bilddatei. Praktisches Gegenstück zu
[`metadata_writer`](https://github.com/reschcloud/metadata_writer), nur
eben mit pro Bild unterschiedlichen Werten statt einheitlicher Metadaten
für den ganzen Ordner.

## Voraussetzungen

1. **Python 3** (3.8 oder neuer reicht).
2. **`requests`-Paket:**
   ```bash
   pip install -r requirements.txt
   ```
3. **ExifTool** — von [exiftool.org](https://exiftool.org) laden. Unter
   Windows `exiftool(-k).exe` in `exiftool.exe` umbenennen. Muss im `PATH`
   erreichbar sein (`exiftool -ver` sollte in einem normalen Terminal
   funktionieren) — sonst `EXIFTOOL_PATH` oben im Skript auf den vollen
   Pfad setzen.
4. **Filmlog-Server (v2) erreichbar** und ein **API-Token**: in Filmlog unter
   *Einstellungen → API-Tokens* anlegen. Das Zertifikat wird geprüft. Nutzt der
   Server eine eigene/private Zertifizierungsstelle (z. B. `resch.cloud ROOT CA`),
   gibt es zwei Möglichkeiten:
   - Empfohlen: deren Root-Zertifikat als PEM-Datei bereitstellen und in der Config
     `"ca_certificate": "pfad/zur/root-ca.pem"` eintragen (relative Pfade gelten ab
     dem Config-Ordner).
   - Alternativ die Prüfung komplett per Config abschalten:
     `"verify_ssl": false`. Dann ist die Verbindung nicht mehr gegen
     Man-in-the-Middle geschützt; nur in vertrauenswürdigen Netzen verwenden.

## Ausführen

```bash
python3 filmlog_client.py
```

(unter Windows: `python filmlog_client.py`)

Version und ExifTool-Prüfung: `python3 filmlog_client.py --version` bzw.
`filmlog-client-windows-x86_64.exe --version`.

## Windows-EXE

Für Windows gibt es bei jedem Release eine fertige
`filmlog-client-windows-x86_64.exe` (in Filmlog unter *Einstellungen → API-Tokens*
oder auf der GitHub-Release-Seite). Sie enthält Python, `requests` und ExifTool samt
Perl-Laufzeit; außer der EXE wird nichts installiert. Die Konfigurationsdatei
`filmlog-client.config.json` wird neben der EXE abgelegt.

Wer die EXE selbst bauen möchte (Windows):

```powershell
pip install -r requirements.txt pyinstaller
pyinstaller --onefile --console --name filmlog-client `
  --add-binary "exiftool.exe;." --add-data "exiftool_files;exiftool_files" `
  filmlog_client.py
```

Dafür `exiftool.exe` und den Ordner `exiftool_files` aus dem Windows-Paket von
[exiftool.org](https://exiftool.org) neben das Skript legen. Die Konfigurationsdatei
`filmlog-client.config.json` wird neben der EXE abgelegt (nicht daneben, wenn sie im
aktuellen Ordner gestartet wird).

## Ablauf

1. Beim ersten Start nach der Filmlog-Server-URL (z. B.
   `https://filmlog.example.org`), dem API-Token und der Zertifikatsprüfung
   (`verify_ssl`, Standard: ja) fragen — alles wird in
   `filmlog-client.config.json` neben dem Skript bzw. der EXE gespeichert. Ist das
   Token ungültig/widerrufen, wird es beim nächsten Start neu abgefragt. Eine alte
   `filmlog-exif-writer.config.json` wird beim ersten Start automatisch übernommen;
   fehlt in einer bestehenden Config `verify_ssl`, wird die Frage einmal nachgeholt.
2. Lädt alle **entwickelten bzw. gescannten, nicht archivierten** Filme und
   zeigt sie zur Auswahl.
3. Zeigt alle Aufnahmen des gewählten Films zur Kontrolle (Motiv, Datum,
   Uhrzeit, Objektiv) — Abbruch möglich, falls das nicht passt.
4. Fragt nach dem Ordner mit den gescannten Bildern (`.tif`, `.tiff`,
   `.jpg`, `.jpeg`, `.png`, alphabetisch sortiert).
5. Vergleicht die Anzahl der Filmlog-Einträge mit der Anzahl gefundener
   Bilddateien — bei Abweichung eine Warnung mit der Möglichkeit,
   trotzdem fortzufahren oder abzubrechen.
6. Zeigt die geplante Zuordnung **Dateiname → Motiv** zur letzten
   Kontrolle.
7. Erst nach ausdrücklicher Bestätigung: schreibt die Metadaten Datei für
   Datei mit `-overwrite_original` (keine `*_original`-Backups).
8. Protokolliert jede geschriebene Datei in `filmlog-client-log.txt` im
   Zielordner.
9. Markiert den Film auf Wunsch als **gescannt** oder **archiviert**.

## Geschriebene EXIF-Tags

| Filmlog-Feld                      | EXIF-Tag                                                             |
| ---------------------------------- | ---------------------------------------------------------------------- |
| Kamera                             | `Make`                                                                |
| Filmname                           | `Model` (EXIF hat kein eigenes Filmstock-Feld)                        |
| ISO (Film bzw. Push/Pull)          | `ISO`                                                                 |
| Objektiv                           | `LensModel`                                                           |
| Motivbeschreibung                  | `ImageDescription`, `XPTitle`                                         |
| Brennweite (aus Objektiv-Stammdaten) | `FocalLength`                                                       |
| Belichtungszeit                    | `ExposureTime`                                                        |
| Blende                             | `FNumber`                                                             |
| Blitz verwendet                    | `Flash` (nur gesetzt, wenn verwendet — sonst kein Tag)                |
| Datum + Uhrzeit                    | `DateTimeOriginal`, `CreateDate`                                       |
| GPS-Koordinaten (falls vorhanden)  | `GPSLatitude`/`GPSLatitudeRef`, `GPSLongitude`/`GPSLongitudeRef`       |

Leere/fehlende Felder werden übersprungen, nicht mit Platzhaltern befüllt.

## Bekannte Grenzen

- Die Zuordnung erfolgt rein über die **alphabetische Reihenfolge** der
  Dateinamen gegen die Reihenfolge der Aufnahmen in Filmlog — passt nur,
  wenn eure Scan-Dateien fortlaufend benannt sind (z. B. `001.tif`,
  `002.tif`, …) und in derselben Reihenfolge aufgenommen wurden. Es findet
  kein inhaltlicher Bildabgleich statt.
- Nutzt die Endpunkte `/api/v2/rolls`, `/api/v2/rolls/<nummer>`,
  `/api/v2/catalog` und `/api/v2/rolls/<nummer>/status` (siehe `docs/API.md`).
