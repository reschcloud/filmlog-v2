# ADR-0036: Login nur mit Passwort, Passwort aus der .env

- **Status:** Superseded by [0050](0050-login-with-username-and-password.md)
- **Datum:** 2026-12-11
- **Ersetzt teilweise:** ADR-0004 (Benutzername, Anlage des Benutzers, Rate-Limit-Schlüssel)

## Kontext

Filmlog hat genau einen Benutzer (ADR-0004). Trotzdem fragte der Login Benutzername und Passwort ab.
Der Name schützt kaum etwas, weil er meist leicht zu erraten ist (`admin`). Die Sicherheit kommt vom
Argon2-Passwort und vom Rate-Limit.

Außerdem wurde `FILMLOG_ADMIN_PASSWORD` nur beim allerersten Start übernommen. Danach stand in der `.env`
ein Passwort, das nach einem Wechsel in der App nicht mehr galt. Es gab damit zwei Quellen für das
Passwort, und die sichtbare war unter Umständen falsch.

## Entscheidung

- **Kein Benutzername.** `POST /auth/login` nimmt nur `password` und `remember`. Ein mitgesendetes
  `username` wird ignoriert, damit ältere Clients und zwischengespeicherte PWA-Versionen weiter
  funktionieren. `/auth/me` und `/auth/login` antworten mit `{"ok": true}`. Die Spalte `users.username`
  entfällt (Migration `0002`). Die Login-Seite hat ein verstecktes Feld `username` mit festem Wert, damit
  Passwortmanager den Eintrag zuordnen können.
- **Die `.env` ist die einzige Quelle des Passworts.** Bei jedem Start wird `FILMLOG_ADMIN_PASSWORD`
  übernommen. Weicht es vom gespeicherten Hash ab, wird neu gehasht und alle Browser-Sitzungen werden
  beendet; API-Tokens bleiben gültig. Stimmt es überein, bleibt alles unverändert.
- **Kein brauchbares Passwort:** Fehlt die Variable, ist sie kürzer als 8 Zeichen oder steht sie auf dem
  Beispielwert `bitte-aendern`, startet die App trotzdem (kein Neustart-Loop, API-Tokens funktionieren).
  Der Login antwortet dann mit `503` und einer Meldung, was in der `.env` zu tun ist; das Log nennt den
  Grund ebenfalls. Ein früher gespeicherter Hash wird in diesem Zustand nicht für neue Logins verwendet.
- **Passwort ändern** geht nur über die `.env` und einen Neustart, bequem mit `./setup.sh password`.
  `POST /auth/password` antwortet mit `410` und einem Hinweis; `filmlog set-password`/`set-user` geben
  nur noch einen Hinweis aus. Die Einstellungen zeigen statt des Formulars einen Hinweis.
- **Rate-Limit:** Fehlversuche werden nur noch pro IP gezählt.
- **Migrationen** laufen mit `PRAGMA foreign_keys=OFF` und prüfen danach `foreign_key_check`. Sonst würde
  der Neuaufbau von `users` (SQLite-Batch) per `ON DELETE CASCADE` Sitzungen und API-Tokens löschen.

## Konsequenzen

- Was in der `.env` steht, gilt. Es gibt keinen zweiten, unsichtbaren Stand mehr.
- Das Passwort liegt weiterhin im Klartext in der `.env` (Rechte `600` durch `setup.sh`).
- Passwortwechsel brauchen Zugriff auf den Server und einen Neustart; unterwegs in der App geht das nicht.
- Bestandsinstallationen, deren Passwort in der App geändert wurde, bekommen nach dem Update wieder das
  Passwort aus der `.env`. Stand dort noch der Beispielwert oder wurde die Zeile gelöscht, ist der Login
  gesperrt, bis ein Passwort gesetzt ist. Das muss in den Release Notes stehen.
- Gespeicherte Passwörter in Passwortmanagern können unter dem alten Namen liegen und müssen eventuell
  neu gespeichert werden.

## Alternativen

- **Benutzername behalten:** verworfen; bringt bei einem Benutzer keinen relevanten Schutz.
- **Kein Passwort in der `.env`, nur per CLI setzen:** verworfen; die `.env` als eine sichtbare Quelle ist
  einfacher zu verstehen und passt zur übrigen Konfiguration.
- **`.env` nur beim ersten Start (bisher):** verworfen; zwei Quellen, von denen die sichtbare falsch sein kann.
- **Erstes Passwort im Browser festlegen:** verworfen; hinter dem Reverse-Proxy könnte jemand anderes
  zuerst kommen.
