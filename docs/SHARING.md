# Setlisten ohne Anmeldung teilen

Ab **0.5.1-dev2** kann ein Bandmitglied eine gespeicherte Setliste über **Setliste teilen** freigeben. Der Empfänger benötigt kein Nextcloud-Konto. Ansichtslinks gelten für die aktuelle Setliste und die darin enthaltenen Lieder. Ab **0.5.3-dev3** können Bearbeitungslinks außerdem Lieder aus der zugehörigen Bibliothek auswählen und hinzufügen; das gilt auch für bereits erstellte Bearbeitungslinks.

## Link erstellen

1. In **Setlisten** die gewünschte Liste öffnen und Änderungen speichern.
2. **Setliste teilen** wählen.
3. Die Berechtigung auswählen:
   - **Ansehen – für Tablet und Auftritt:** Liedfolge, Notizen und Liedblätter ansehen; mit **Auftritt starten** die große Leseansicht öffnen.
   - **Bearbeiten – einschließlich Lieder hinzufügen:** zusätzlich den Namen ändern, Positionen verschieben, Notizen bearbeiten, Lieder entfernen oder wiederholen und neue Positionen aus der Bibliothek ergänzen.
4. Gültigkeit wählen: 1, 7, 30 oder 90 Tage beziehungsweise ohne Ablaufdatum. Voreinstellung: 30 Tage. Nextcloud-Vorgaben können die Dauer begrenzen.
5. **Link erstellen** und **Link kopieren** wählen. Schlägt das automatische Kopieren fehl, wird das Linkfeld zum manuellen Kopieren markiert.

Der vollständige Link erscheint nur direkt nach der Erstellung. Später werden lediglich Berechtigung und Ablaufdatum angezeigt. Bei Bedarf einen neuen Link erstellen und den alten widerrufen. Ansichts- und Bearbeitungslinks sind getrennt: Ein Ansichtslink kann auch dann nicht schreiben, wenn der Empfänger im selben Browser als Eigentümer angemeldet ist.

Jeder mit einem Bearbeitungslink kann die freigegebene Setliste ändern. Über **+ Lieder hinzufügen** stehen die aktuell lesbaren und teilbaren Lieder aus der Bibliothek dieser Setliste zur Auswahl. In der normalen Setlistenansicht wird anschließend mit **Setliste speichern** gespeichert. Im Auftrittsmodus werden Ergänzungen und Reihenfolgeänderungen sofort gespeichert. Der Link erlaubt weder das Bearbeiten von Lieddateien noch das Löschen der ganzen Setliste oder das Erstellen weiterer Freigaben. Andere Bibliotheken und Setlisten bleiben privat. Ansichtslinks erhalten keine Bibliotheksauswahl. Ein Liedblatt wird über den öffentlichen Link erst lesbar, wenn das Lied in der gespeicherten Setliste enthalten ist. Gleichzeitiges Speichern erkennt Versionskonflikte; der zweite Entwurf wird nicht still überschrieben.

## Änderungen und Widerruf

Links zeigen denselben gespeicherten Stand, keine Kopie. Bereits geöffnete Setlistenansichten übernehmen Änderungen mit **Aktuellen Stand laden**. Im Auftrittsmodus werden Reihenfolge und Notizen beim erneuten Start geladen. Bei einem Speicherfehler erscheint außerdem **Aktuellen Stand laden** direkt im Fehlerhinweis der Liedliste. Dabei bleibt die gerade angezeigte Position anhand ihrer Eintrags-ID erhalten; wurde sie entfernt, wird die nächstgelegene verbleibende Position angezeigt. Beim Liedwechsel wird die aktuelle Datei erneut angefragt.

Unter **Setliste teilen → Deine erstellten Links → Widerrufen** beendet der Ersteller den weiteren Zugriff über den jeweiligen Link. Jeder verwaltet seine eigenen Links. Bereits angezeigte oder vom Empfänger kopierte Inhalte lassen sich dadurch nicht zurückholen; es gibt kein Hintergrund-Polling. Beim nächsten Abruf greifen Widerruf, Ablauf und aktuelle Rechte. Löschen der Setliste entfernt auch ihre Freigaben. Beim Löschen eines Benutzerkontos entfernt Songbook die von diesem Konto erstellten Links.

## Tablet-Zugriff

Den kopierten Link auf dem Tablet im Browser öffnen und **Auftritt starten** wählen. Schriftgröße, Positionsauswahl und Vor-/Zurück funktionieren auch ohne Anmeldung. Die Akkorde verwenden dieselben Textanker wie die interne Liedblatt-Ansicht. **Transponieren** ist auch mit Ansichtslinks verfügbar und verändert nur die eigene Anzeige; siehe [TRANSPOSITION.md](TRANSPOSITION.md).

Die Adresse muss vom Tablet erreichbar sein. `localhost`, `127.0.0.1` und `::1` verweisen immer auf das Gerät, auf dem der Browser läuft. Solche Links vom Mac funktionieren deshalb nicht auf einem Tablet. Songbook weist im Freigabedialog darauf hin. Für die Band die erreichbare, korrekt konfigurierte HTTPS-Adresse der Nextcloud verwenden und den Link dort erzeugen. Die App ändert weder Netzwerkfreigaben noch Nextclouds vertrauenswürdige Domains automatisch. Offline-Nutzung ist nicht enthalten.

## Voraussetzungen und Serverregeln

Der Ersteller braucht READ und SHARE am Bibliotheksordner, für Bearbeitungslinks zusätzlich UPDATE. Auch jede Lieddatei muss aktuell lesbar und teilbar sein. Entzogene Freigaben, deaktivierte Benutzer und fehlende Änderungsrechte eines Bearbeitungslinks sperren weitere Abrufe. Für weitergeteilte Ordner gelten Nextclouds tatsächliche Mount-Rechte einschließlich der Weiterfreigabe-Regel.

Die Freigabe-API, öffentliche Links und das Teilen für den Ersteller müssen in Nextcloud erlaubt sein. Eine globale Passwortpflicht für öffentliche Links deaktiviert diese passwortlosen Setlisten-Links. Ausnahmen von der Passwortpflicht für einzelne Gruppen werden konservativ nicht verwendet. Eine konfigurierte Standard- oder erzwungene Link-Ablaufzeit begrenzt neue und bestehende Links. Bereits vorhandene eigene Links lassen sich über die Verwaltungs-API auch nach einer Sperre widerrufen; im geöffneten Freigabedialog bleibt diese Aktion verfügbar. Maximal 100 eigene Links pro Setliste; ältere Links können vorher widerrufen werden.

## API und Speicherung

Authentifizierte OCS-Verwaltung unter `/ocs/v2.php/apps/songbook/api/v1`:

| Methode und Pfad | Funktion |
| --- | --- |
| `GET /setlists/{id}/shares` | Eigene Link-Metadaten, `canCreate`, `canEdit`, maximale Dauer |
| `POST /setlists/{id}/shares` | JSON `{ "permission": "read" oder "edit", "days": 0, 1, 7, 30 oder 90 }`; Antwort mit `share` und einmaliger `url` |
| `DELETE /setlists/{id}/shares/{shareId}` | Eigenen Link widerrufen |

Öffentliche Routen unter `/apps/songbook`:

| Methode und Pfad | Funktion |
| --- | --- |
| `GET /s/{token}` | Öffentliche Nextcloud-Seite |
| `GET /s/{token}/setlist` | Aktuelle Liste; JSON `{ "setlist": … }` |
| `GET /s/{token}/choices` | Nur Bearbeitungslink: aktuelle lesbare und teilbare Liedmetadaten der zugehörigen Bibliothek |
| `GET /s/{token}/songs/{songId}` | Aktuell enthaltenes Lied; JSON `{ "song": … }` |
| `PUT /s/{token}/setlist` | Nur Bearbeitungslink: JSON mit `revision`, `name`, vollständigen `items` |

Schreibanfragen benötigen Nextclouds Browser-CSRF-Token, auch ohne Benutzeranmeldung. Eine Gast-Sitzung und deren Request-Token entstehen beim Öffnen der öffentlichen Seite. Die öffentliche JSON-API verwendet keine OCS-Hülle. Entzogene oder abgelaufene Links liefern die Nextcloud-Fehlerseite beziehungsweise HTTP 404; Clients behandeln auch Nicht-JSON-Antworten als Fehler.

Die Migration `Version000501Date20261128000000` legt `songbook_setlist_shares` an. 32 kryptografisch zufällige Bytes bilden den Linktoken. In der Datenbank steht ausschließlich dessen SHA-256-Hash neben Setlisten-ID, Ersteller, Berechtigung und Zeitwerten. Die URL selbst ist ein Zugriffsgeheimnis und sollte nicht in öffentliche Beiträge oder Fehlerberichte gelangen. Webserver können angefragte URLs in Zugriffslogs erfassen. Antworten verwenden `Cache-Control: no-store`, `Referrer-Policy: no-referrer` und bei öffentlichen Routen `X-Robots-Tag: noindex, nofollow`.

Die Umsetzung nutzt Nextclouds [PublicShareController und PublicTemplateResponse](https://docs.nextcloud.com/server/stable/developer_manual/digging_deeper/publicpage.html). Die Middleware validiert Tokens, schützt Schreibanfragen vor CSRF und begrenzt anonyme Anfragen. Songbook prüft zusätzlich die aktuelle Setlistenzuordnung, Dateirechte und Serverrichtlinien. Die Bibliothek wird ausdrücklich aus den Mounts des Linkerstellers aufgelöst; die globale Benutzersitzung wird nicht umgestellt.

Physische Tablet-Tests sowie zusätzliche Speicher-/Datenbanksysteme bleiben Teil der Geräte- und Releasefreigabe.
