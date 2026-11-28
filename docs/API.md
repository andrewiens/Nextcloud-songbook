# OCS-API v1 – Phase 5

Der Auftrittsmodus verwendet ausschließlich die bestehenden lesenden Endpunkte für Setlisten und Lieder. Phase 5 ergänzt keine schreibenden Endpunkte oder Datenbanktabellen.

Basis: `/ocs/v2.php/apps/songbook/api/v1/`. Alle Endpunkte erfordern Nextcloud-Authentifizierung. Browser verwenden `@nextcloud/axios` für den Request-Token und `@nextcloud/router` für das Installations-Unterverzeichnis. `NoAdminRequired` erlaubt gewöhnliche Benutzer; kein API-Endpunkt deaktiviert CSRF. Nur die navigierbare HTML-Seite trägt `NoCSRFRequired`.

JSON über `Accept: application/json` oder `format=json` anfordern. Antworten stehen in `ocs.data`; zusätzlich muss `ocs.meta.status` gleich `ok` sein. Externe Clients verwenden unterstützte Nextcloud-Authentifizierung und `OCS-APIRequest: true`.

| Methode / Pfad | Eingabe | Inhalt von `ocs.data` |
| --- | --- | --- |
| GET `status` | – | `app`, installierte `version`, `apiVersion: 1`, `capabilities: {songLibrary: true, setlists: true}` |
| GET `folders` | Query `folderId`, 0 = eigene Dateien | `{folder, folders}` mit jeweils `id`, `name`, benutzerrelativem `path` |
| GET `libraries` | – | `{libraries: [...]}` mit zugänglichen Bibliotheken |
| POST `libraries` | JSON `{name, folderId}` | `{library}`; derselbe Ordner liefert dieselbe Bibliothek |
| GET `songs` | Query `libraryId`, optional `search`, `sort` | `{songs: [...], warnings: [...]}` |
| GET `songs/{id}` | interne Song-ID | `{song}` einschließlich `content`, `revision` und `canEdit` |
| POST `songs` | JSON `{libraryId, filename, content}` | `{song}`; neue Datei ohne Überschreiben |
| PUT `songs/{id}` | JSON `{content, revision}` | `{song}` nach erfolgreicher Speicherung |
| GET `songs/{id}/export` | interne Song-ID | `{song}` mit exaktem UTF-8-Original in `content` |
| POST `songs/import` | JSON `{libraryId, filename, content}` | `{song}` einschließlich des gespeicherten Originals |
| POST `libraries/{id}/sync` | Bibliotheks-ID | `{songs: [...], warnings: [...]}` ohne Suchfilter |

Bibliothek: `{id, name, folderId, canImport}`. Song: `{id, fileId, filename, title, artist, key, version}`. IDs werden als JSON-Zahlen übertragen. `id` ist die interne Song-ID, `fileId` die Nextcloud-Datei-ID. `version` ist ein Speicher-ETag für den Index. Detail-, Erstellungs-, Speicher- und Exportantworten enthalten zusätzlich `content`, `revision` (SHA-256 der Originalbytes, 64 kleine Hexzeichen) und `canEdit`. Für PUT ausschließlich die beim Öffnen gelieferte `revision` verwenden; das ETag ist kein Konflikttoken.

Beispiel eines Imports (nur selbst erstellter Beispieltext):

```json
{"libraryId": 1, "filename": "Probe.cho", "content": "{title: Probe}\r\n{key: D}\r\n[D]Unser Test.\r\n"}
```

Der Originaltext wird unverändert geschrieben; UTF-8-BOM, Zeilenenden und unbekannte Direktiven bleiben erhalten. Import und Neuerstellung überschreiben keine vorhandenen Dateien. Nach einem unterbrochenen Import zuerst aktualisieren: Die Datei kann bereits gespeichert sein, obwohl die Antwort den Browser nicht erreicht hat.

## Regeln und Fehler

Bibliotheksnamen: 1–100 Zeichen, keine Steuerzeichen. Das persönliche Wurzelverzeichnis darf nicht als Bibliothek verbunden werden. Verbinden und Importieren erfordern Lese- und Anlegerechte im Zielordner. Jeder Dateizugriff wird aus der aktuellen Benutzersicht aufgelöst; bekannte IDs ersetzen keine Freigabe.

Import: nichtleerer UTF-8-Text ohne Nullbytes, maximal 262.144 Bytes; Dateiname maximal 255 UTF-8-Bytes, ohne Pfadbestandteile, Steuerzeichen oder führenden Punkt. Endungen `.cho`, `.pro`, `.chordpro`, unabhängig von Großschreibung. Der ausgewählte Ordner enthält höchstens 1.000 direkte Einträge. Ungültige bestehende Dateien werden mit Warnung ausgelassen. Unterordner werden nicht rekursiv durchsucht.

Suche: maximal 200 Zeichen; Teilstring in Titel, Interpret, Tonart oder Dateiname, ohne Beachtung der Großschreibung. `%` ist ein normales Suchzeichen. `sort` ist `title` (Standard), `artist` oder `key`; bei gleichem Wert entscheidet die Song-ID.

| HTTP-Code | Bedeutung |
| --- | --- |
| 400 | Ungültige IDs, Felder, Namen oder Sortierung |
| 401 / 403 | Fehlende Anmeldung oder fehlende Berechtigung |
| 404 | Datei/Bibliothek fehlt oder ist aus dieser Benutzersicht nicht erreichbar |
| 409 | Namenskollision, abweichende Revision/Datei-ID oder temporäre Dateisperre |
| 412 | Nextcloud lehnt fehlenden/ungültigen CSRF-Token ab |
| 413 | Datei- oder Verzeichnislimit überschritten |
| 422 | Leerer oder ungültiger ChordPro-Text |
| 503 | Speicher oder Index momentan nicht verfügbar |
| 507 | Speicherplatz reicht nicht aus / Schreiben nicht vollständig möglich |

PUT erfordert Lese- und Aktualisierungsrechte an der bestehenden Datei. Anlegerechte allein reichen nicht aus; umgekehrt erfordert Bearbeiten keine Anlegerechte. Der Server vergleicht die Revision innerhalb desselben exklusiv gesperrten Streams, in den er anschließend schreibt. Bei HTTP 409 bleiben Serverdatei und lokaler Entwurf erhalten. Nach unklarer Netzwerkantwort zuerst den aktuellen Stand laden/abgleichen, bevor erneut gespeichert wird.

Export liefert einen regulären OCS-JSON-Umschlag. Der Browser erstellt daraus eine UTF-8-Datei mit Originalnamen; dies ist kein PDF-Export. Unbekannte Direktiven, BOM und Zeilenenden werden nicht durch den Parser neu erzeugt. Grenzen der Bearbeitung und unterstützte Speicher: [PHASE3.md](PHASE3.md).

Lieddateien werden weiterhin über Nextcloud Files gelöscht; ein Songbook-Endpunkt dafür ist noch nicht vorhanden. Offizielle Grundlagen: [OCS-Routing](https://docs.nextcloud.com/server/stable/developer_manual/basics/routing.html#ocs-routes), [Controller-Sicherheit](https://docs.nextcloud.com/server/stable/developer_manual/basics/controllers.html), [Dateisystem](https://docs.nextcloud.com/server/stable/developer_manual/basics/storage/filesystem.html).


## Setlisten

| Methode / Pfad | Eingabe | Inhalt von `ocs.data` |
| --- | --- | --- |
| GET `setlists` | Query `libraryId` | `{setlists: [Summary], canEdit}` |
| POST `setlists` | `{libraryId, name}` | `{setlist}`; leere Setliste mit Revision 1 |
| GET `setlists/{id}` | Setlisten-ID | `{setlist}` einschließlich aktueller Liedmetadaten |
| PUT `setlists/{id}` | `{revision, name, items?}` | `{setlist}`; atomare Änderung von Name und optional Einträgen |
| PUT `setlists/{id}/items` | `{revision, items}` | `{setlist}`; Name bleibt erhalten |
| DELETE `setlists/{id}` | JSON `{revision}` | `{deleted: true}`; Lieddateien bleiben erhalten |

Summary: `{id, libraryId, name, revision, createdAt, updatedAt}`. Zeitwerte sind Unix-Sekunden. Detail ergänzt `canEdit` und `items`. Ein Eintrag ist `{id, songId, position, notes, song}`. `position` ist nullbasiert und lückenlos. `song` enthält die aktuell zugänglichen Songmetadaten (keinen Quelltext) oder `null`, wenn die Datei fehlt, verschoben oder unlesbar/ungültig ist. Der Quelltext wird bei Bedarf über `GET songs/{songId}` frisch geladen.

Zum Speichern sind Einträge `{id?, songId, notes?}` in der gewünschten Reihenfolge zu senden. Ohne `id` entsteht eine neue Position; eine vorhandene `id` gehört zu genau dieser Setliste und behält ihre `songId`. Dieselbe `songId` darf beliebig oft bis zum Eintragslimit vorkommen, dieselbe Eintrags-ID nur einmal. Nicht mehr mitgesendete Einträge werden entfernt. Bestehende Positionen mit fehlenden Liedern dürfen beibehalten, sortiert und mit Notizen versehen werden; neue Positionen erfordern ein aktuell lesbares Lied derselben Bibliothek. Einträge sind keine Kopien der Lieddateien.

Beispiel für zwei Vorkommen desselben Liedes:

```json
{"revision": 1, "name": "Freitagsprobe", "items": [{"songId": 7, "notes": "Intro"}, {"songId": 7, "notes": "Zugabe, Capo 2"}]}
```

Alle Setlistenoperationen prüfen erneut den Bibliotheksordner aus der Sicht des angemeldeten Benutzers. READ erlaubt Lesen, READ + UPDATE erlaubt Anlegen, Umbenennen, Sortieren, Notizen und Löschen; CREATE allein reicht nicht. Eintrags- und Setlisten-IDs gewähren selbst keine Berechtigung.

Namen: 1–100 UTF-8-Zeichen nach Trimmen, keine Steuerzeichen. Maximal 200 Positionen, je Notiz maximal 1000 UTF-8-Zeichen; Tabulator und Zeilenumbrüche sind erlaubt. Die Übersicht liefert höchstens 1000 Setlisten, darüber HTTP 413. Positive IDs/Revisionen müssen unter 9007199254740991 liegen. Für Updates und Löschen muss die zuletzt gelesene Revision gesendet werden. Ein veralteter Stand führt zu HTTP 409; die gesamte Änderung wird zurückgerollt. Ungültige Einträge verändern weder Namen noch Reihenfolge. Nach einer unklaren Netzwerkantwort aktuellen Stand vergleichen, bevor erneut geschrieben wird. Das Anlegen ist nicht idempotent.
