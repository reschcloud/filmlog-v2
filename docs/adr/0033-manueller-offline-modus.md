# ADR-0033: Manueller Offline-Modus und ehrlicher Verbindungsstatus

- **Status:** Accepted
- **Datum:** 2026-11-30

## Kontext

Im Feld gibt es Netze, die „online“ melden, aber Requests hängen lassen oder erst nach dem Timeout
scheitern. `navigator.onLine` sagt nur, dass ein Netzwerkinterface existiert – nicht, ob der Server
antwortet. Eine Aufnahme soll in dieser Lage sofort in die Offline-Queue, statt 15–20 Sekunden auf einen
Request zu warten. Gleichzeitig braucht es einen sichtbaren, bedienbaren Zustand statt einer stillen
Annahme.

## Entscheidung

- **Schalter im Header:** Der Verbindungsstatus ist immer sichtbar und antippbar. Er zeigt vier Zustände:
  `online` (grün), `offline` (rot, kein Netz), `offline` im manuellen Modus (orange, vom Nutzer
  abgeschaltet) und `kein Netz` (rot, Server nicht erreichbar).
- **Bedienung:** Online → manueller Offline-Modus an. Manuell → wieder online und Senden versuchen.
  Hart offline → Hinweis. „Server nicht erreichbar“ → sofortige Prüfung.
- **Persistenz:** Der manuelle Modus liegt in `localStorage` (`filmlog.offline`), gilt pro Gerät und wird
  über das `storage`-Event an alle Tabs weitergegeben.
- **Harter Offline-Modus:** `isNetworkBlocked()` bricht API-Requests sofort mit einem `NetworkError` ab,
  `fetchCached` liefert nur den lokalen Cache (ohne Cache einen Fehler), `flushQueue` überspringt das
  Senden und neue Aufnahmen gehen direkt in die Queue. Der Login bleibt erreichbar, weil der Schalter
  auch auf dem Login sichtbar ist.
- **Weiches Offline:** `isOffline()` schließt zusätzlich einen fehlgeschlagenen Erreichbarkeitscheck ein.
  Dann werden Aufnahmen sicher eingereiht, aber Queue-Flush und Leseversuche ohne Cache dürfen den Server
  weiter probieren, damit sich die App von selbst erholt.
- **Erreichbarkeit:** Ein leichter `GET /healthz` mit 4 s Timeout prüft beim Start, bei `online`, bei
  Rückkehr der Sichtbarkeit und – solange nicht erreichbar – alle 30 s. Jede HTTP-Antwort außer
  502/503/504 gilt als erreichbar; Netzwerkfehler und Timeouts markieren „nicht erreichbar“. Auch ein
  erfolgreicher API-Request bzw. ein Netzwerkfehler aktualisiert den Zustand.
- **Zentrale Stelle:** Offline-Entscheidungen laufen über `frontend/src/lib/connection.ts`, nicht direkt
  über `navigator.onLine`.

## Konsequenzen

- Bei schlechtem Netz kann der Nutzer bewusst abschalten; Aufnahmen landen ohne Wartezeit in der Queue.
- Die Anzeige ist ehrlicher als `navigator.onLine`: „WLAN an, Server weg“ wird sichtbar.
- Der manuelle Modus ist eine bewusste Geräteeinstellung und überlebt Reloads; er wird nicht automatisch
  zurückgesetzt.
- Im manuellen Modus sind nicht gecachte Ansichten (Filme, Suche, Stats) nicht lesbar. Das ist die
  Konsequenz aus „kein Paket raus“ und wird durch den Schalter sichtbar.

## Alternativen

- **Nur `navigator.onLine` anzeigen:** verworfen; erkennt weder captive Portals noch einen nicht
  erreichbaren Server.
- **Automatisch bei jedem Fehler offline schalten:** verworfen; ein einzelner Timeout soll den Nutzer
  nicht dauerhaft aussperren. Der Zustand „nicht erreichbar“ ist deshalb weich und erholt sich selbst.
- **Offline-Modus nur für Schreibzugriffe:** verworfen; bei wackligem Netz hängen auch Lesezugriffe, und
  der Schalter würde weniger leisten als sein Name verspricht.
- **Einstellung unter „Mehr“:** verworfen; der Zustand muss im Feld sofort sichtbar und mit einem Tap
  erreichbar sein.
