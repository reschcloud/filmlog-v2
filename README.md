# Filmlog v2

Webapp zur Dokumentation analoger Filme und ihrer Aufnahmen – mobil im Browser, als PWA installierbar,
auch offline nutzbar. Läuft als **ein Docker-Container** mit SQLite-Datei (kein eigener DB-Container).

Neu gegenüber v1: schnell auch bei vielen Tausend Aufnahmen, Login, Belichtungszeiten/Blenden sinnvoll sortiert
und normalisiert, Vorschläge (Objektiv pro Kamera, Kapazität, Motive, Orte in der Nähe), Statusmodell
offen → abgeschlossen → entwickelt → gescannt → archiviert, Volltextsuche, erweiterte Statistik mit Karte,
Offline-Warteschlange, YAML-Import aus v1, JSON-Export und SQLite-Backup.

<p align="center">
  <img src="docs/screenshots/start.png" alt="Startseite mit offenen Filmen, letzter Aufnahme und Filmen zum Entwickeln" width="260">
  <img src="docs/screenshots/statistik.png" alt="Statistik der letzten 30 Tage nach Filmtyp, Kamera und Filmstock" width="260">
  <img src="docs/screenshots/statistik-karte.png" alt="Statistik über alle Aufnahmen mit Karte der Aufnahmeorte" width="260">
</p>

## Schnellstart

Voraussetzungen: Docker mit `git`; das Compose-Plugin ist empfohlen, aber optional (das Setup-Skript
fällt auf reines `docker` zurück). Auf einem Raspberry Pi das 64-Bit-System verwenden
(das Image gibt es für amd64 und arm64).

```bash
git clone https://github.com/reschcloud/filmlog-v2.git
cd filmlog-v2
./setup.sh install
```

Das Skript legt `.env` an (und fragt nach dem Passwort), zieht das fertige Image und startet den
Container. Manuell geht es genauso mit `cp .env.example .env`, `docker compose pull` und
`docker compose up -d`.

Für eigene Änderungen am Code `./setup.sh install --build` verwenden (oder
`docker compose up -d --build`; baut lokal, auch auf einem Pi; das kann einige Minuten dauern).

Meldet der Server `docker: unknown command: docker compose`, fehlt das Compose-Plugin – siehe
[Ohne Compose-Plugin](#ohne-compose-plugin-nur-docker).

Die App läuft dann auf `http://127.0.0.1:8001` und gehört hinter einen Reverse-Proxy mit TLS
(GPS im Browser und der Service Worker brauchen HTTPS). Beispiel **Caddy**:

```
filmlog.example.org {
    reverse_proxy 127.0.0.1:8001
}
```

Nur im LAN ohne HTTPS: in `.env` `FILMLOG_SECURE_COOKIES=false` setzen, sonst funktioniert der Login nicht.

Die Daten liegen in `./data/filmlog.db` (SQLite, WAL-Modus). Datenbank-Migrationen laufen beim Start automatisch.

## Setup-Skript

`setup.sh` bündelt Installation und Update:

| Befehl | Zweck |
|---|---|
| `./setup.sh install` | Erstinstallation: `.env` anlegen, Image ziehen, Container starten |
| `./setup.sh update` | Sicherheitskopie, `git pull`, neues Image, Neustart, Healthcheck |
| `./setup.sh status` | Container, Health und laufende Version |
| `./setup.sh password` | Passwort in `.env` neu setzen und Container neu starten (beendet alle Sitzungen) |

Optionen: `--build` (lokal bauen), `--no-git` (beim Update kein `git pull`), `--dry-run` (nur anzeigen,
nichts ausführen). Das Skript nutzt `docker compose`, wenn vorhanden, sonst reines `docker`.

Vor einem Update wird die Datenbank gesichert: im laufenden Container über `filmlog backup`, sonst als
Kopie der SQLite-Dateien unter `data/backup-…`. Von diesen automatischen Kopien bleiben die letzten **7**
erhalten; ältere entfernt das Skript. Manuell benannte Backups (`backup-2026-11-28.sqlite`) werden nicht
angetastet. Schlägt der Healthcheck nach dem Neustart fehl, bleibt die Sicherheitskopie erhalten.

## Aktualisieren

Kurzfassung: `./setup.sh update` (Sicherheitskopie, `git pull`, `pull --policy always`, Neustart).

Manuell neue Version holen (Repo und Image). Die Daten in `./data` bleiben unverändert, Schemaänderungen
werden beim Start automatisch migriert:

```bash
cd filmlog-v2
docker compose exec filmlog filmlog backup /data/backup-$(date +%F).sqlite   # Sicherheitskopie
git pull
docker compose pull --policy always   # "--policy always" ist nötig, siehe unten
docker compose up -d
docker compose ps                     # Status sollte "healthy" sein
docker compose logs --tail 20         # Start und Migrationen prüfen
```

`docker compose pull` allein überspringt das Laden, wenn ein Image mit dem Tag `:2` schon lokal liegt
(`pull_policy: missing` sorgt dafür, dass ein Neustart ohne Netz funktioniert). Es meldet dann
„Image is already present locally“ und arbeitet mit dem alten Stand weiter. Deshalb beim Update immer
`--policy always` – oder in einem Schritt: `docker compose up -d --pull always`.

Welche Version läuft, verrät:

```bash
docker compose exec filmlog python -c "import filmlog; print(filmlog.__version__)"
```

Wer lokal baut (eigene Änderungen), nimmt stattdessen:

```bash
./setup.sh update --build
```

oder manuell `git pull && docker compose up -d --build`.

**Zurück auf eine ältere Version** (z. B. wenn ein Update Probleme macht):

```bash
git fetch --tags
git checkout v2.0.0                   # gewünschter Tag
docker compose up -d --build           # baut den Stand des Tags lokal
```

Achtung: Migrationen laufen nur vorwärts. Wenn eine neuere Version das Schema schon geändert hat, passt eine
ältere Version eventuell nicht mehr dazu – dann die Sicherheitskopie von vor dem Update zurückholen
(Container stoppen, `./data/filmlog.db*` durch die Kopie ersetzen, Container starten). Deshalb die Kopie
vor dem Update.

Wer aus einem ausgecheckten Tag baut, sollte danach wieder auf `main` wechseln: `git checkout main`.

## Ohne Compose-Plugin (nur `docker`)

Das Setup-Skript erkennt das automatisch und nutzt reines `docker`. Manuell gibt es zwei Wege.

**A) Plugin nachinstallieren** (empfohlen, dann funktionieren alle Befehle oben):

```bash
# Docker aus dem offiziellen Docker-Repo (docker-ce):
sudo apt-get update && sudo apt-get install -y docker-compose-plugin

# Docker aus den Ubuntu-Paketquellen:
sudo apt install docker-compose-v2

docker compose version        # erwartet: Docker Compose version v2.x
```

Bei einer Snap-Installation von Docker ist das Nachinstallieren umständlich; dort besser Docker nativ
installieren oder Weg B nutzen.

**B) Direkt mit `docker`** – dieselben Befehle von Hand, `.env` wird per `--env-file` gelesen (inklusive
`PUID`/`PGID`):

```bash
docker pull ghcr.io/reschcloud/filmlog:2
docker rm -f filmlog 2>/dev/null
docker run -d --name filmlog --restart unless-stopped \
  --env-file .env \
  -p 127.0.0.1:8001:8001 \
  -v "$PWD/data:/data" \
  ghcr.io/reschcloud/filmlog:2
```

Statt der Compose-Befehle dann:

| Compose | nur docker |
|---|---|
| `docker compose logs -f filmlog` | `docker logs -f filmlog` |
| `docker compose ps` | `docker ps --filter name=filmlog` |
| `docker compose exec filmlog filmlog …` | `docker exec -it filmlog filmlog …` |
| `docker compose down` | `docker rm -f filmlog` |

Aktualisieren ohne Compose: Backup, `docker pull ghcr.io/reschcloud/filmlog:2`, dann `docker rm -f filmlog`
und denselben `docker run`-Befehl erneut. Die Ausfallzeit sind nur die Sekunden bis zum Start des neuen
Containers; `./data` bleibt erhalten.

## Daten aus v1 übernehmen

Entweder in der App unter **Einstellungen → Import** (`db.yaml` + `optionen.yaml` hochladen, erst Probelauf,
dann importieren) oder per Kommandozeile:

```bash
cp /pfad/zu/v1/data/*.yaml ./data/
docker compose exec filmlog filmlog import-v1 /data/db.yaml /data/optionen.yaml --dry-run
docker compose exec filmlog filmlog import-v1 /data/db.yaml /data/optionen.yaml
```

Filmnummern bleiben erhalten, die Nummernvergabe setzt bei `next_film_number` fort. Belichtungszeiten und Blenden
werden normalisiert (`1/125s` → `1/125`, `5,6` → `f/5.6`), ISO/Typ/Format der Filme aus dem Namen erkannt,
passende Objektive je Kamera aus der Historie abgeleitet. Ein erneuter Import überspringt vorhandene Filme.

## Verwaltung

```bash
./setup.sh password                     # Passwort in .env ändern und neu starten
docker compose exec filmlog filmlog backup /data/backup.sqlite
docker compose logs -f filmlog
```

Backup geht auch in der App (Einstellungen → Backup) oder einfach durch Kopieren von `./data` bei gestopptem Container.

## Konfiguration (`.env`)

| Variable | Standard | Bedeutung |
|---|---|---|
| `FILMLOG_ADMIN_PASSWORD` | – | Anmeldepasswort (kein Benutzername), mind. 8 Zeichen. Gilt bei jedem Start; eine Änderung beendet alle Sitzungen. |
| `FILMLOG_SECURE_COOKIES` | `true` | Session-Cookie nur über HTTPS |
| `FILMLOG_SESSION_DAYS` | `90` | Dauer „Angemeldet bleiben“ |
| `FILMLOG_SESSION_HOURS_SHORT` | `12` | Dauer ohne „Angemeldet bleiben“ |
| `FORWARDED_ALLOW_IPS` | private Netze | Proxys, deren `X-Forwarded-For` vertraut wird (für das Login-Rate-Limit) |
| `PUID` / `PGID` | `1000` | Benutzer/Gruppe, als die die App läuft; `./data` wird beim Start auf diese Werte umgestellt |
| `TZ` | `Europe/Berlin` | Zeitzone für Zeitstempel |

## EXIF-Writer

`client/filmlog_exif_writer.py` schreibt die Aufnahmedaten per ExifTool in gescannte Bilder (siehe
`client/README.md`). Er meldet sich mit einem **API-Token** an (Einstellungen → API-Tokens) und ist in der App
unter Einstellungen als ZIP herunterladbar.

## Entwicklung

```
backend/    FastAPI, SQLAlchemy 2, Alembic, pytest      → backend/filmlog/
frontend/   Vite + TypeScript, PWA                       → frontend/README.md
client/     EXIF-Writer
docs/API.md API-Vertrag
docs/adr/  Architekturentscheidungen (ADRs)
docs/OFFENE-PUNKTE.md  offene Prüfungen und Vorschläge
```

```bash
# Backend
cd backend && python -m venv .venv && . .venv/bin/activate && pip install -e '.[dev]'
FILMLOG_DATA_DIR=./devdata FILMLOG_ADMIN_PASSWORD=geheim1234 \
  FILMLOG_SECURE_COOKIES=false uvicorn filmlog.main:app --reload
pytest && ruff check filmlog tests

# Frontend (Dev-Server mit Proxy auf :8000)
cd frontend && npm install && npm run dev
```

Schemaänderungen: Modell in `backend/filmlog/models.py` ändern und eine neue Migration erzeugen und prüfen:

```bash
python -c "from filmlog.migrate import alembic_config as a; from alembic import command; \
command.revision(a(), message='beschreibung', autogenerate=True)"
```

Die GitHub Action testet Backend und Frontend und baut bei Push auf `main` bzw. Tags `v*` ein Multi-Arch-Image
(amd64 + arm64) nach `ghcr.io/reschcloud/filmlog`.

## Herkunft

v2 ist ein Neubau von [filmlog v1](https://github.com/reschcloud/filmlog) (Flask + YAML-Datei, ohne Login).
Die Daten lassen sich übernehmen, siehe oben. Fragen und Fehler zu v1 gehören ins alte Repository.

## Lizenz

Copyright (C) 2026 Michael Resch

Lizenziert unter der **European Union Public Licence v. 1.2 (EUPL-1.2)**, siehe `COPYING`.
Die Lizenz ist unter anderem mit GPLv2, GPLv3, AGPLv3, MPL-2.0 und LGPL kompatibel.

Schriftarten und weitere Drittkomponenten: siehe `THIRD-PARTY-NOTICES.md`. Die Schriftarten
TMT Limkin und Nunito stehen unter der SIL Open Font License 1.1; die Lizenztexte liegen unter
`frontend/public/licenses/` und werden mit der App ausgeliefert. In der App führt
„Mehr → Lizenzen“ auf die Lizenzseite.
