# Filmlog

Webapp zur Dokumentation analoger Filme und ihrer Aufnahmen – mobil im Browser, als PWA installierbar, auch
offline nutzbar. Läuft als **ein Docker-Container** mit SQLite-Datei (kein eigener Datenbank-Container).

<p align="center">
  <img src="docs/screenshots/start.png" alt="Startseite mit offenen Filmen, letzter Aufnahme und Filmen zum Entwickeln" width="260">
  <img src="docs/screenshots/statistik.png" alt="Statistik der letzten 30 Tage nach Filmtyp, Kamera und Filmstock" width="260">
  <img src="docs/screenshots/statistik-karte.png" alt="Statistik über alle Aufnahmen mit Karte der Aufnahmeorte" width="260">
</p>

## Schnellstart

Ein Linux-Server (amd64 oder arm64, z. B. ein Raspberry Pi mit 64-Bit-System) mit Docker und dem Compose-Plugin;
fehlt Docker, bietet das Skript an, es zu installieren.

```sh
curl -fsSL https://raw.githubusercontent.com/reschcloud/filmlog-v2/main/setup.sh | sh
```

`setup.sh` legt den Ordner `filmlog-v2` an (in einem leeren Ordner installiert es direkt dort), holt das neueste
Release, legt `.env` an, fragt nach dem Anmeldepasswort (leer lassen = zufällig erzeugen) und ob ein
HTTPS-Reverse-Proxy davor sitzt, startet die App und zeigt am Ende Adresse und Passwort. Filmlog läuft dann auf
`http://127.0.0.1:8001` und gehört hinter einen Reverse-Proxy mit TLS ([Beispiel](#reverse-proxy-und-tls)) – GPS
im Browser und der Service Worker brauchen HTTPS.

**Update** – im Installationsordner: `./setup.sh update` (Einzelheiten: [Update](#update)).

**Deinstallieren** – im Installationsordner: `./setup.sh uninstall`. Stoppt und entfernt die App und fragt einzeln,
bevor es `data/`, `.env` und `backups/` löscht; danach den Ordner löschen.

Wer Filmlog bisher aus einem Git-Checkout betrieben hat (`git clone` + altes `setup.sh`), zieht einmal um:
[Umzug einer Git-Installation](#umzug-einer-git-installation).

## Update

Im Installationsordner:

```sh
./setup.sh update
```

Filmlog sieht einmal täglich nach, ob es ein neues Release gibt, und zeigt es unter „Mehr“ und in den
Einstellungen neben der Version. Vor dem Update zeigt `setup.sh`, was zu beachten ist, und legt eine Sicherung an;
geht etwas schief, führt `./setup.sh rollback` zur vorigen Version samt Daten zurück
([Befehle](#befehle)).

## Funktionen

- Filme und Aufnahmen erfassen, auch offline (Warteschlange, die beim nächsten Netz sendet); ein Tap auf einen
  offenen Film öffnet direkt die Aufnahme.
- Belichtungszeiten und Blenden werden normalisiert und sinnvoll sortiert (`1/125s` → `1/125`, `5,6` → `f/5.6`).
- Vorschläge: Objektiv pro Kamera, Kapazität, Motive, Orte in der Nähe.
- Statusmodell offen → abgeschlossen → entwickelt → gescannt → archiviert, mit Hinweisen auf der Startseite.
- Volltextsuche, Statistik mit Karte der Aufnahmeorte.
- Import aus Filmlog v1 (YAML), JSON-Export, SQLite-Backup in der App.
- Filmlog-Client: schreibt die Aufnahmedaten per ExifTool in gescannte Bilder
  (siehe [client/README.md](client/README.md)); er meldet sich mit einem API-Token an (Einstellungen →
  API-Tokens). Für Windows gibt es eine fertige EXE inklusive ExifTool, als Fallback das Python-Skript im
  ZIP.

Filmlog v2 ist ein Neubau von [Filmlog v1](https://github.com/reschcloud/filmlog) (Flask + YAML-Datei, ohne Login).

## Konfiguration

Alle Einstellungen stehen in `.env`; [`.env.example`](.env.example) erklärt jede. Nach einer Änderung:
`docker compose up -d`.

| Variable | Standard | Bedeutung |
|---|---|---|
| `FILMLOG_VERSION` | setzt `setup.sh` | installiertes Release |
| `FILMLOG_PORT` | `8001` | veröffentlichter Port |
| `FILMLOG_BIND` | `127.0.0.1` | veröffentlichte Adresse; `0.0.0.0` macht die App direkt erreichbar (nur im LAN, ohne TLS) |
| `FILMLOG_ADMIN_PASSWORD` | zufällig | Anmeldepasswort (kein Benutzername), mind. 8 Zeichen. Gilt bei jedem Start; eine Änderung beendet alle Sitzungen. |
| `FILMLOG_SECURE_COOKIES` | `true` | Session-Cookie nur über HTTPS; nur im LAN ohne HTTPS auf `false` |
| `FILMLOG_SESSION_DAYS` | `30` | Dauer „Angemeldet bleiben“ (Tage) |
| `FILMLOG_SESSION_HOURS_SHORT` | `12` | Dauer ohne „Angemeldet bleiben“ |
| `FILMLOG_UPDATE_CHECK` | `true` | täglicher Blick auf GitHub nach neuen Releases (sendet keine Daten) |
| `FILMLOG_MAP_TILES` | `true` | Kartenhintergrund der Statistik: der Server lädt OpenStreetMap-Kacheln und speichert sie zwischen |
| `FORWARDED_ALLOW_IPS` | private Netze | Proxys, deren `X-Forwarded-For` vertraut wird (Login-Rate-Limit) |
| `PUID` / `PGID` | aufrufender Benutzer | Benutzer/Gruppe, als die die App läuft; `./data` wird beim Start darauf umgestellt |
| `TZ` | `Europe/Berlin` | Zeitzone für Zeitstempel |

**Passwort ändern:** `FILMLOG_ADMIN_PASSWORD` in `.env` setzen, dann `docker compose up -d`. In der App lässt es
sich nicht ändern; die `.env` ist die einzige Quelle.

**Passkeys:** Unter **Einstellungen → Passkeys** lassen sich Passkeys anlegen, um sich ohne Passwort anzumelden
(Face ID, Touch ID, Geräte-PIN oder Passwortmanager). Das Passwort aus der `.env` funktioniert immer. Passkeys
brauchen HTTPS mit gültigem Zertifikat und einen Domainnamen. Sie gelten nur für die Domain, unter der sie angelegt
wurden. Eine Passwortänderung löscht sie nicht: Passkeys verlorener Geräte in den Einstellungen löschen.

## Betrieb

### Befehle

```sh
./setup.sh status          # Container, Health, installierte und neueste Version
./setup.sh update [X.Y.Z]  # auf das neueste oder ein bestimmtes Release
./setup.sh rollback        # vorige Version mit den Daten von vor dem letzten Update
./setup.sh backup          # Sicherung von data/, .env und compose.yaml nach backups/
./setup.sh uninstall       # stoppen und entfernen; fragt, bevor Daten gelöscht werden
./setup.sh help
# Optionen: --yes (keine Rückfragen, z. B. per Cron), --no-start (nur einrichten)
```

Ohne Skript:

```sh
# in .env: FILMLOG_VERSION=X.Y.Z
docker compose pull && docker compose up -d
```

Eigene Änderungen am Compose-Setup gehören in `compose.override.yaml`; Updates fassen diese Datei nie an.

### Reverse-Proxy und TLS

Filmlog spricht nur HTTP und gehört hinter einen Reverse-Proxy mit Zertifikat. Beispiel **Caddy**:

```
filmlog.example.org {
    reverse_proxy 127.0.0.1:8001
}
```

Nur im LAN ohne HTTPS: in `.env` `FILMLOG_SECURE_COOKIES=false` setzen, sonst funktioniert der Login nicht.

### Backup und Wiederherstellung

`./setup.sh backup` schreibt `backups/filmlog-v2-<Zeitstempel>.tar.gz` mit `data/`, `.env` und `compose.yaml`
(der Container ist dabei kurz gestoppt). Die Sicherung zusätzlich auf ein anderes System kopieren. Vor jedem
Update legt `setup.sh` eine eigene Sicherung an (`backups/pre-update-…`). Von den automatischen Sicherungen bleiben die letzten 5; die mit
`./setup.sh backup` angelegten löscht `setup.sh` nie.

In der App gibt es außerdem **Einstellungen → Backup** (SQLite-Datei) und **Export als JSON**.

Wiederherstellen auf einem neuen Server: installieren, mit `docker compose down` stoppen, das Archiv im
Installationsordner auspacken, mit `docker compose up -d` starten.

### Umzug einer Git-Installation

Bis v2.11.0 lief Filmlog aus einem Git-Checkout mit dem Image `ghcr.io/reschcloud/filmlog:2`. Dieses Image
bekommt keine neuen Versionen mehr. Einmaliger Umzug in einen Installationsordner (Pfade anpassen):

```sh
docker exec filmlog filmlog backup /data/vor-umzug.sqlite   # zusätzliche Sicherung
docker stop filmlog && docker rm filmlog                    # alten Container entfernen

mkdir ~/filmlog && cd ~/filmlog          # neuer, leerer Ordner: das Skript installiert direkt hier
curl -fsSL https://raw.githubusercontent.com/reschcloud/filmlog-v2/main/setup.sh | sh -s -- --no-start
cp -a /pfad/zum/filmlog-v2-checkout/data/. data/
docker compose up -d && ./setup.sh status
```

Der alte Container heißt `filmlog`; die Befehle sprechen ihn direkt an, weil `docker compose` im Checkout nach einem
`git pull` schon die neue `compose.yaml` liest. Bei `--no-start` fragt das Skript nach dem Passwort: das bisherige
eingeben (oder danach in `.env` eintragen).
Eigene Werte aus der alten `.env` (z. B. `FILMLOG_SECURE_COOKIES`, `FORWARDED_ALLOW_IPS`) von Hand übernehmen.
Der veröffentlichte Port bleibt `127.0.0.1:8001`, der Reverse-Proxy muss nicht angepasst werden. Läuft alles,
kann der alte Checkout gelöscht werden.

### Daten aus v1 übernehmen

Entweder in der App unter **Einstellungen → Import** (`db.yaml` + `optionen.yaml` hochladen, erst Probelauf,
dann importieren) oder per Kommandozeile:

```sh
cp /pfad/zu/v1/data/*.yaml ./data/
docker compose exec app filmlog import-v1 /data/db.yaml /data/optionen.yaml --dry-run
docker compose exec app filmlog import-v1 /data/db.yaml /data/optionen.yaml
```

Filmnummern bleiben erhalten, die Nummernvergabe setzt bei `next_film_number` fort. ISO/Typ/Format der Filme werden
aus dem Namen erkannt, passende Objektive je Kamera aus der Historie abgeleitet. Ein erneuter Import überspringt
vorhandene Filme.

### Fehlersuche

```sh
docker compose ps
docker compose logs --tail 100 app
```

Meldet der Login „Kein Passwort konfiguriert“ oder „Beispielwert“, fehlt in `.env` ein gültiges
`FILMLOG_ADMIN_PASSWORD` (mind. 8 Zeichen) – setzen und `docker compose up -d`.

## Entwicklung

Anleitungen für die Entwicklung und für Coding-Agents stehen in [AGENTS.md](AGENTS.md), Entscheidungen mit
Begründung in [docs/adr/](docs/adr/README.md), der API-Vertrag in [docs/API.md](docs/API.md), offene Punkte in
[docs/backlog.md](docs/backlog.md).

```sh
git clone https://github.com/reschcloud/filmlog-v2.git
cd filmlog-v2

# Backend
cd backend && python -m venv .venv && . .venv/bin/activate && pip install -e '.[dev]'
FILMLOG_DATA_DIR=./devdata FILMLOG_ADMIN_PASSWORD=geheim1234 FILMLOG_SECURE_COOKIES=false \
  FILMLOG_UPDATE_CHECK=false uvicorn filmlog.main:app --reload
pytest && ruff check filmlog tests

# Frontend (Dev-Server mit Proxy auf :8000)
cd frontend && npm install && npm run dev

# Container aus dem Checkout (in .env: FILMLOG_VERSION=dev)
docker compose -f compose.yaml -f compose.dev.yaml up -d --build
```

Releases: `./scripts/release.sh X.Y.Z` (siehe AGENTS.md); der Tag baut das Image
`ghcr.io/reschcloud/filmlog-v2` (amd64 + arm64) und veröffentlicht danach das GitHub-Release.

## Lizenz

Filmlog steht unter der [European Union Public Licence 1.2](LICENSE) (EUPL-1.2). Drittkomponenten und ihre
Lizenzen stehen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); in der App führt „Mehr → Lizenzen“ auf die
Lizenzseite.
