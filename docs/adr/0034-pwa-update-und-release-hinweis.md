# ADR-0034: PWA-Update verzögern und Release-Hinweis

- **Status:** Accepted
- **Datum:** 2026-11-30
- **Ergänzt:** ADR-0010 (Update-Verhalten)

## Kontext

ADR-0010 hält `autoUpdate`, `skipWaiting` und `clientsClaim` fest, damit nach einem Deployment keine
alten Assets weiterlaufen. Der neue Service Worker kann die Seite aber mitten in der Aufnahme neu laden.
Entwürfe retten die Eingabe, ein laufender Request und seine Rückmeldung gehen verloren.

Gleichzeitig soll die App unaufdringlich zeigen, wenn auf GitHub eine neuere Version veröffentlicht
wurde. Das darf den Feld-Kernprozess nicht stören und im manuellen Offline-Modus keine Pakete senden.

## Entscheidung

- **Update weiter automatisch:** `autoUpdate`, `skipWaiting` und `clientsClaim` bleiben. Es gibt keinen
  Update-Dialog.
- **Reload aufschieben:** `registerSW` bekommt `onNeedReload`. Statt sofort neu zu laden, wartet die App,
  bis
  - der Aufnahme-Modus (`capture-mode`) beendet ist,
  - kein API-Request mehr läuft (`hasActiveRequests()`),
  - bei sichtbarer App kein Eingabefeld fokussiert ist.
  Geprüft wird nach `focusout`, `visibilitychange` und alle 10 Sekunden. Der neue Service Worker ist dann
  bereits aktiv; der Reload holt nur noch die neuen Assets.
- **Release-Hinweis unter „Mehr“:** Ein kleiner, wegklickbarer Hinweis zeigt die neueste GitHub-Release-
  Version, wenn sie neuer als `__APP_VERSION__` ist. Er nennt die aktuelle Version und verlinkt die
  Release-Seite.
- **Netz schonen:** Der Hinweis wird höchstens einmal pro 24 Stunden über
  `GET /repos/reschcloud/filmlog-v2/releases/latest` geholt und im bestehenden Frontend-Cache abgelegt.
  Im manuellen Offline-Modus und bei fehlendem Netz wird nicht angefragt; ein vorhandener Stand darf
  angezeigt werden. Fehler werden still ignoriert.
- **Wegklicken pro Version:** Die weggeklickte Version liegt in `localStorage`; eine neuere Version zeigt
  den Hinweis wieder.

## Konsequenzen

- Ein Update kann bis zum nächsten sicheren Moment warten. Das ist gewollt: Der Feld-Kernprozess hat
  Vorrang vor dem sofortigen Asset-Wechsel.
- Der Release-Hinweis ist nicht sekundengenau; er kann bis zu 24 Stunden alt sein. Das reicht für eine
  Information, die nicht Teil des Aufnahmeprozesses ist.
- GitHub ist eine zusätzliche externe Abhängigkeit für den Hinweis. Fällt sie aus, bleibt die App
  unverändert nutzbar.
- Die API-Rate von GitHub wird durch die 24-Stunden-Cachezeit nicht belastet.

## Alternativen

- **Update-Prompt:** verworfen; ADR-0010 will im Feld keine Update-Dialoge.
- **Sofort neu laden:** verworfen; unterbricht Aufnahme und laufende Requests.
- **Kein Release-Hinweis:** verworfen; der Nutzer soll einen verfügbaren Stand sehen können, ohne die
  App oder GitHub manuell zu prüfen.
- **Update-Hinweis auf der Startseite:** verworfen; die Startseite gehört dem Kernprozess im Feld.
