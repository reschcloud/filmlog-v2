# Architecture decision records

Decisions behind Filmlog with their reasons. Format and rules: [template.md](template.md),
ADR-0037 and AGENTS.md ("Architecture decisions"). Accepted ADRs are not rewritten; a changed
decision gets a new ADR that supersedes the old one (in whole or in part).

- **Language:** 0001–0036 are German (header `# ADR-NNNN: …`, `**Status:**`, `**Datum:**`) and stay
  as they are. From 0037 on, ADRs are English in the format of `template.md` (reschcloud project
  standard 1.0, ADR-0042).
- **Status:** accepted, superseded by NNNN, deprecated (older ADRs: `Accepted`, `Superseded`,
  `Deprecated`). Partial replacements are noted in the status column.
- File names are ASCII: `NNNN-kebab-title.md`.

## Index

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-offener-film-oeffnet-aufnahme.md) | Ein Tap auf einen offenen Film öffnet direkt die Aufnahme; Details sind eine Sekundäraktion. | Accepted (Filmliste: 0032) |
| [0002](0002-systemarchitektur.md) | FastAPI + SQLAlchemy 2 + SQLite/WAL und Vanilla TypeScript + Vite in einem Container. | Accepted |
| [0003](0003-single-container-sqlite.md) | Eine Instanz, eine SQLite-Datei im Volume, Backup als Datei/`VACUUM INTO`. | Accepted |
| [0004](0004-auth-single-user.md) | Single-User-Auth: Argon2, Session-Cookie, Bearer-Tokens, CSRF-Header. | Accepted (Benutzername und Passwortquelle durch ADR-0051 ersetzt) |
| [0005](0005-api-und-sprache.md) | Deutscher Vertrag nach außen, englische JSON-Felder, `docs/API.md` + `types.ts` als Quelle. | Accepted |
| [0006](0006-messwerte-normalisierung.md) | Belichtungszeit/Blende als Label plus numerischer Wert, serverseitig normalisiert. | Accepted |
| [0007](0007-datenintegritaet.md) | Filmnummern nie wiederverwenden, Migrationen nur vorwärts, Positionen in `services.py` pflegen. | Accepted |
| [0008](0008-volltextsuche-fts5.md) | Volltextsuche über SQLite FTS5, Index und Trigger in Migration 0001. | Accepted |
| [0009](0009-offline-und-datenverlust.md) | Offline-Aufnahmen über IndexedDB-Queue mit `client_id`; Entwürfe und Fehler-Queue verhindern Verlust. | Accepted |
| [0010](0010-pwa-cache-und-update.md) | Gehashte Assets immutable, `index.html`/Service Worker ohne Cache, API immer NetworkOnly. | Accepted |
| [0011](0011-deployment-und-rechte.md) | Port 8001 hinter externem TLS-Proxy; Container startet root, App läuft als PUID:PGID. | Accepted (Port, Tags, Compose: 0038) |
| [0012](0012-v1-import.md) | v1-YAML-Import idempotent, in einer Transaktion, mit Probelauf und Bericht. | Accepted |
| [0013](0013-statusmodell.md) | Linearer Filmstatus mit Datumsfeldern; Rückschritte löschen spätere Daten; Archiv ist lesbar. | Accepted |
| [0014](0014-hash-routing.md) | Hash-Routing (`#film/42/5`) ohne Server-Routen; Deep-Links und Zurück-Button bleiben einfach. | Accepted |
| [0015](0015-feld-ui-und-navigation.md) | Field-first-UI: untere Navigation, Aufnahme-Modus, 44-px-Ziele, Details einklappen, Minimalismus. | Accepted |
| [0016](0016-suche-paginierung.md) | Suche mit Offsets/Limits und `*_has_more`; Frontend lädt explizit nach. | Accepted |
| [0017](0017-exif-client.md) | ExifTool-Client ist eigenständig, nutzt `/api/v2` mit Bearer-Token und wird als ZIP verteilt. | Accepted (Name, TLS-Config, optionale EXE: 0046) |
| [0018](0018-tests-und-qualitaet.md) | Tests gegen temporäre SQLite, Backend `pytest`/`ruff`, Frontend `tsc`/`vite`, CI für beides. | Accepted |
| [0019](0019-normalisierter-katalog.md) | Kameras, Objektive, Filmstocks, Zeiten und Blenden sind normalisierte Katalog-Entitäten; Archiv statt Löschen. | Accepted |
| [0020](0020-frontend-daten-cache.md) | Nur Katalog/Dashboard/Vorschläge werden gecacht; Listen, Details, Suche und Stats bleiben live. | Accepted |
| [0021](0021-navigation-ohne-aufnahme-eintrag.md) | Untere Navigation ohne generischen „Aufnahme“-Eintrag; Aufnahme startet filmbezogen. | Accepted |
| [0022](0022-field-typografie-und-zurueck.md) | Mindestgrößen für Feldtexte und ein deutlich sichtbarer Zurück-Button. | Accepted |
| [0023](0023-design-experiment-rams-tesla.md) | Design „Rams × Tesla“: orange Filmliste, große Typografie, reduzierte Flächen. | Accepted |
| [0024](0024-zeichen-nur-fuer-richtung.md) | Zeichen nur für Richtung/native Bedienung; Objektaktionen als deutsche Verben, kein Icon-Satz. | Accepted (Zeichen als Icons: 0043) |
| [0025](0025-light-mode.md) | Light Mode als gespeicherte Darstellung; Dunkel bleibt Standard. | Accepted (Auto: 0026) |
| [0026](0026-auto-darstellung.md) | Auto-Darstellung folgt live der Systemeinstellung; Standard für neue Nutzer. | Accepted |
| [0027](0027-kein-zurueck-pfeil.md) | Kein Zurück-Pfeil im Header; Navigation über Bottom-Nav, Marke und Systemgeste. | Accepted |
| [0028](0028-iphone-grundregeln.md) | iPhone-Grundregeln: Hover nur für Zeiger, :active-Feedback, helle Controls auf Karten, Tastatur nur auf Absicht. | Accepted |
| [0029](0029-aufnahme-ohne-layoutspruenge.md) | Aufnahme ohne Layout-Sprünge: fester Platz für Nachgeladenes, Leiste mit konstanter Höhe, Meldungen als Toast. | Accepted (Speicherleiste: 0031) |
| [0030](0030-kompaktes-handy-layout.md) | Kompaktes Handy-Layout, Speicherbutton beim neuen Film im Formularfluss, nach einer Aufnahme zurück zu Start. | Accepted |
| [0031](0031-aufnahme-im-formularfluss.md) | Aufnahme ohne Filmauswahl und ohne feste Speicherleiste; eine Detailzeile mit Datum/Uhrzeit. | Accepted (ersetzt ADR-0029 „Speicherleiste“; Detailzeile: 0044) |
| [0032](0032-filmliste-oeffnet-details.md) | Filmliste öffnet Details; Startseite bleibt Aufnahme. Volle Filme lassen sich dort abschließen. | Accepted (ersetzt ADR-0001 für die Filmliste; offene Filme: 0045) |
| [0033](0033-manueller-offline-modus.md) | Manueller Offline-Modus im Header, ehrlicher Status über `/healthz`, Aufnahmen gehen sofort in die Queue. | Accepted |
| [0034](0034-pwa-update-und-release-hinweis.md) | PWA-Reload nur im sicheren Moment; GitHub-Release-Hinweis unter „Mehr“ mit 24-h-Cache. | Accepted (ergänzt ADR-0010; Abruf des Hinweises: 0039) |
| [0035](0035-lizenz-eupl-1.2.md) | Projektlizenz EUPL-1.2; Drittlizenztexte und Lizenzseite werden mit der App ausgeliefert. | Accepted |
| [0036](0036-login-nur-passwort.md) | Login nur mit Passwort, kein Benutzername; Passwort gilt bei jedem Start aus der `.env`. | Superseded by [0050](0050-login-with-username-and-password.md) (ersetzte teilweise ADR-0004; `setup.sh password`: 0038) |
| [0037](0037-record-architecture-decisions.md) | Record architecture decisions as ADRs in the standard format (English from 0037). | accepted |
| [0038](0038-install-and-update.md) | Install and update with the shared setup.sh contract; image `ghcr.io/reschcloud/filmlog-v2`, pinned `FILMLOG_VERSION`. | accepted (supersedes 0011 and 0036 in part) |
| [0039](0039-update-check.md) | Update check on the server, `FILMLOG_UPDATE_CHECK`, hint with `./setup.sh update`. | accepted (supersedes 0034 in part) |
| [0040](0040-design-principles.md) | Follow the shared design principles, with Filmlog's field deviations. | accepted (icon deviation removed by 0043) |
| [0041](0041-map-tiles-through-the-server.md) | Map tiles through the server; the browser loads nothing from third parties. | accepted |
| [0042](0042-reschcloud-standard.md) | Follow the reschcloud project standard 1.0, with recorded deviations. | accepted |
| [0043](0043-material-design-icons.md) | Material Design Icons for the remaining signs; actions stay German verbs. | accepted (supersedes 0024 in part, removes a deviation of 0040) |
| [0044](0044-compact-detail-row-in-the-capture-form.md) | Collapsed detail row shows only set values as chips, GPS failure as a warning pin. | accepted (supersedes 0031 in part) |
| [0045](0045-films-list-without-open-rolls.md) | The "Filme" list shows only finished rolls; open rolls stay on the start page. | superseded by 0048 |
| [0046](0046-filmlog-client-name-tls-and-exe.md) | Rename to Filmlog-Client, allow a private CA via `ca_certificate`, keep PyInstaller EXE build optional. | accepted (supersedes 0017 in part; Windows EXE: 0047) |
| [0047](0047-windows-client-exe-with-exiftool.md) | Build a Windows client EXE with bundled ExifTool in release CI and serve it from the app. | accepted (supersedes 0046 in part) |
| [0048](0048-open-rolls-in-list-and-editable-frames.md) | Open rolls return to the film list; all non-archived rolls allow frame insert/duplicate/delete. | accepted (supersedes 0045; filter: 0049) |
| [0049](0049-roll-list-status-filters.md) | Film list filters Offen / Entwickelt / Archiviert as independent toggles, open and developed active by default. | accepted |
| [0050](0050-login-with-username-and-password.md) | Login with username and password from `.env`; "Angemeldet bleiben" lasts 30 days. | superseded by [0051](0051-password-only-login-with-pishow-form.md) (superseded 0036) |
| [0051](0051-password-only-login-with-pishow-form.md) | Password-only login again; sign-in form built like the one of pishow for iOS AutoFill. | accepted (supersedes 0050) |
| [0052](0052-passkeys-in-addition-to-the-password.md) | Passkeys as a second way to sign in; the password from `.env` always works. | accepted |
| [0053](0053-clean-up-before-updates-and-backups.md) | `setup.sh` cleans up before it writes and never deletes manual backups. | accepted (supplements 0038) |
