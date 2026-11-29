# Architektur und Phasengrenzen

Songbook läuft als native Nextcloud-App. Nextcloud stellt Anmeldung, Dependency Injection, Dateisystem, Datenbank und API-Middleware bereit. Vue 3 und TypeScript werden zu lokalen JavaScript-/CSS-Dateien gebaut. Es gibt keinen zusätzlichen Anwendungsserver oder Dienst für Banddaten.

## Daten und Zugriffsrechte

Eine Bibliothek verweist auf einen ausdrücklich ausgewählten bestehenden Ordner. Freigaben verwaltet Nextcloud Files. `PermissionService` löst Ordner ausschließlich unter `IRootFolder::getUserFolder()` des angemeldeten Benutzers auf. Bibliotheks- und Song-IDs verleihen keine Rechte. Beim Öffnen muss die Datei weiterhin ein lesbares direktes Kind des Bibliotheksordners sein.

Die Migration erzeugt `songbook_libraries` und `songbook_songs` mit Nextclouds Datenbankabstraktion. Eine Ordner-ID ist eindeutig; pro Bibliothek und Datei-ID existiert höchstens ein Song. Der Index enthält nur Metadaten, keine führende Kopie des Liedtexts. Eine Umbenennung innerhalb derselben Bibliothek erhält die interne Song-ID.

`FileChangedListener` invalidiert Metadaten bei `NodeWrittenEvent`, `NodeRenamedEvent` und `NodeDeletedEvent`. Er liest keine fremden Lieddateien und lässt einen Fehler des erneuerbaren Index nicht zum Abbruch einer Files-Operation führen. Zusätzlich gleicht jede Liedliste sichtbare Datei-IDs, Namen und ETags ab. Unveränderte Dateien müssen nicht erneut gelesen werden.

Gelöschte oder aus der Bibliothek verschobene Dateien erscheinen nicht mehr und lassen sich über alte Song-IDs nicht öffnen. Indexzeilen können verbleiben. Sie werden nicht anhand der möglicherweise eingeschränkten Sicht eines Lesers global gelöscht. Administrative Bereinigung und Bibliothekslöschung sind noch offen; das gilt auch für Metadaten aus Integrationstests.

## Import und Konflikte

`ChordProService` prüft Dateiname, UTF-8 und Größe. `ImportWriter` verwendet eine exklusive native Ordnersperre und die öffentliche Storage-API `fopen(path, 'x')` zur ausschließlichen Neuerstellung. `Folder::newFile()` kann überschreiben und kollidiert unter dieser Sperre mit seinen eigenen verschachtelten Sperren. Deshalb wird es hier nicht verwendet. Es gibt keinen unsicheren Rückfall auf Schreibmodus `w`, wenn ein Speicher `x` nicht unterstützt.

Die Operation prüft aktuelle Ordnerrechte, vorhandene Dateinamen, Kapazität und Speicherplatz. Nach dem Schreiben aktualisiert die öffentliche Updater-API den Nextcloud-Dateicache; anschließend werden `NodeCreatedEvent` und `NodeWrittenEvent` ausgelöst. Scheitert das Schreiben nach erfolgreicher Neuerstellung, wird nur die eigene unvollständige Datei unter der gehaltenen Sperre entfernt. Scheitert später der Songindex, bleibt die Originaldatei erhalten und wird beim nächsten Abgleich erneut erfasst.

Dieser Create-only-Pfad ist auf lokalem Nextcloud-Speicher und Benutzerfreigaben getestet. Externe Speicher, Verschlüsselung, Gruppenordner-ACLs und Erweiterungen mit eigenen Schreib-/Scan-Hooks brauchen gesonderte Freigabetests. Die Storage-API durchläuft nicht automatisch dieselben Vorab-Hooks wie jede Node-API-Operation. Eine Produktionsfreigabe für solche Kombinationen ist damit nicht gegeben.

`version` enthält weiterhin das ETag für den Index. Der Editor verwendet unabhängig davon `revision`, den SHA-256 der tatsächlichen Originalbytes. `SongWriter` öffnet über die öffentliche `File::fopen('r+')`-API einen nicht vorab kürzenden Lese-/Schreibstream. In der geprüften Nextcloud 35.0.2 hält dieser Stream die native exklusive Dateisperre bis zum Schließen. Erst unter dieser Sperre werden Inhaltshash, Datei-ID und Speicherplatz geprüft. Dann wird vollständig geschrieben, auf die neue Länge gekürzt und gespült. Die öffentliche Updater-API aktualisiert den Dateicache, ein Node-Ereignis invalidiert den Songindex.

Die Nextcloud-Vorab-Schreibhooks werden dabei durchlaufen. Deaktivierte Nextcloud-Dateisperrung oder ein ungeeigneter Stream führen zum Fehler, ohne Rückfall auf einen ungeschützten Schreibweg. Bei einem partiellen Schreibfehler wird das vorherige Original unter derselben Sperre zurückgeschrieben; auch Exceptions aus Storage-Wrappern lösen diesen Versuch aus. Dauerhafte Speicherfehler oder ein Prozess-/Systemausfall sind keine atomare Transaktion und können eine Wiederherstellung verhindern. Der Browser erhält bei Fehlern seinen Entwurf und bietet dessen Download. Die normalen Nextcloud-Backups bleiben erforderlich.

Speichern braucht UPDATE-Rechte an der Datei, Neuerstellung CREATE-Rechte im Ordner. Neue Lieder und Import nutzen denselben kollisionsgeschützten Create-Pfad.

## Oberfläche

`App.vue` steuert Navigation und Bibliotheksauswahl. `LibrarySettings.vue` verbindet Ordner; `SongLibrary.vue` übernimmt Suche, Sortierung und Import. `SongEditor.vue` hält Original, Entwurf und Revision, `SongSheet.vue` rendert die Live-Vorschau. `DraftGuard.vue` schützt Navigation und Bibliothekswechsel über einen Nextcloud-Dialog. API-Antworten werden zur Laufzeit validiert. Abbruchsignale verhindern, dass eine verspätete Antwort eine neuere Auswahl überschreibt. Beim Öffnen verweigerter Dateien werden veraltete Listendaten entfernt. Scheitert dagegen das Speichern nach Rechteentzug, bleibt der bereits bearbeitete lokale Entwurf zum Herunterladen erhalten. Inhalte werden als Text interpoliert, niemals als HTML ausgeführt.

Grenzen: 256 KiB je Lied, höchstens 1.000 direkte Verzeichniseinträge, keine rekursive Indizierung. Der Index erkennt Titel (`title`/`t`), Interpret (`artist`) und Tonart (`key`). Die zusätzliche Vorschau-Teilmenge ist in [PHASE3.md](PHASE3.md) dokumentiert. Der Parser verändert niemals den gespeicherten Quelltext. Es gibt keine dauerhafte Speicherung von Lieddaten im Browser.

## Gemeinsame Setlisten

Die zusätzliche Migration `Version000400Date20261126000000` erzeugt `songbook_setlists` und `songbook_setlist_items`. Der Kopf verweist auf die Bibliothek und führt Name, Revision, Ersteller und Zeitwerte. Jede Position besitzt eine stabile eigene ID, die Song-ID, eine nullbasierte Position und eine Notiz. Ein eindeutiger Index auf `(setlist_id, position)` verhindert doppelte Positionen. Indizes auf Bibliotheks- und Song-ID unterstützen die Zuordnung. Beziehungen werden portabel im Service geprüft; keine datenbankspezifischen Fremdschlüssel oder Löschkaskaden.

`SetlistController` schützt die OCS-Endpunkte. `SetlistService` prüft bei jedem Zugriff den aktuellen Bibliotheksordner über `PermissionService::setlistFolder()`. Lesen benötigt READ, jede Änderung READ + UPDATE. Die Dateianlegerechte CREATE sind davon unabhängig. Verweise auf Songs anderer Bibliotheken werden abgewiesen. Der Service löst jede eindeutige Song-ID aus der aktuellen Benutzersicht auf; fehlende/ungültige Dateien erscheinen als `song: null`, ohne alte Metadaten preiszugeben. Die Position bleibt bestehen. So werden fremde oder gelöschte Dateien nicht über einen veralteten Index sichtbar.

`SetlistStore` lädt Kopf und Positionen mit einem einzelnen LEFT JOIN aus einem konsistenten Datenbankstand. Die Schreibtransaktion beginnt mit einem bedingten Update des Kopfes: Nur `id` plus erwartete `revision` dürfen passen. Genau eine Änderung muss erfolgen, sonst HTTP 409. Erst danach werden die Einträge in derselben Transaktion ersetzt, wobei vorhandene Eintrags-IDs erhalten bleiben. Fehler rollen die gesamte Transaktion zurück. Löschen entfernt Positionen und Kopf gemeinsam. Die Nextcloud-Dateien werden dabei nicht angefasst.

`Setlists.vue` hält einen lokalen Entwurf mit separaten Schlüsseln für noch nicht gespeicherte Positionen. Drag-and-drop über Pointer Capture und beschriftete Pfeil-Schaltflächen ändern dieselbe Reihenfolge. Ein Speichervorgang übermittelt Name und sämtliche Einträge zusammen. Navigation und Browser-Schließen verwenden denselben Entwurfsschutz wie der Liededitor. Ein Konflikt erhält den Entwurf. Die Liedansicht verfolgt die gewählte Position auch nach dem Sortieren und lädt den Quelltext beim Öffnen/Navigieren neu. `SongSheet.vue` bleibt die gemeinsame Akkorddarstellung. Es gibt weder dauerhaften Browsercache noch kopierte Liedtexte in Setlisten.

## Tablet- und Auftrittsmodus

`PerformanceView.vue` öffnet eine gespeicherte Setliste erneut über die bestehende OCS-API. Die beim Start geladene Reihenfolge und ihre Notizen bleiben während des Auftritts stabil. Die ausgewählte Eintrags-ID bestimmt die Startposition; doppelte Liedreferenzen bleiben getrennte Positionen. Ungespeicherte Setlisten müssen zuerst gespeichert oder verworfen werden. Auch Benutzer mit ausschließlich READ-Rechten können den Auftritt starten.

Die Komponente verwendet ein natives modales HTML-`dialog`, über Vue Teleport direkt im Dokument. `showModal()` macht die darunterliegenden Bearbeitungsfelder inaktiv und enthält den Tastaturfokus. Die optionale Fullscreen API verwendet das innere Anzeigeelement, da ein `dialog` selbst kein zulässiges Vollbildziel ist. Vollbild braucht eine Benutzeraktion; fehlende Unterstützung oder eine Ablehnung lässt die normale bildschirmfüllende Leseansicht nutzbar. Schließen bricht offene Anfragen ab und verlässt eigenes Vollbild. Grundlagen: [HTML-Dialog](https://html.spec.whatwg.org/multipage/interactive-elements.html#the-dialog-element), [Fullscreen Standard](https://fullscreen.spec.whatwg.org/).

Jeder Liedwechsel und „Neu laden“ liest die aktuelle Originaldatei mit erneuter serverseitiger Rechteprüfung. Alte Inhalte werden beim Wechsel sofort entfernt; Abbruchsignale verhindern verspätete Antworten. Fehler lassen Position, Navigation und erneutes Laden verfügbar. Während ein Lied angezeigt wird, gibt es kein Hintergrund-Polling. Bereits gelesene Inhalte verschwinden daher bei einer später entzogenen Freigabe erst beim nächsten Abruf oder Schließen. Es entsteht keine zusätzliche Offline-Kopie.

`SongSheet.vue` und seine Akkordanker bleiben unverändert. Eine CSS-Variable skaliert Text, Akkorde und Überschriften gemeinsam. Nur die Schriftgrößenpräferenz (16–40 px) wird unter `songbook.performance.fontSize` lokal gespeichert; blockierter oder ungültiger Speicher fällt auf 24 px zurück. Liedtexte und Setlisten werden nicht in Local Storage geschrieben. Kopf- und Fußsteuerung bleiben beim Scrollen erreichbar. Pfeiltasten wechseln die Position, außer in Eingabefeldern und der Liedliste. Die Ansicht verwendet die Nextcloud-Farben und unterstützt schmale Bildschirme.

Ab 0.5.2 ersetzt eine aufklappbare linke `nav` die bisherige Positionsauswahl. Sie verwendet stabile Eintrags-IDs, `aria-current` und Positionsnummern mit Notizen. Der aktive Eintrag wird beim Öffnen fokussiert und bei Positionswechseln in den sichtbaren Menübereich gescrollt. Über 900 px ist die Liste angedockt; darunter überlagert sie das Liedblatt, das währenddessen `inert` ist. Beim Zuklappen (einschließlich mobiler Auswahl und Escape) kehrt der Fokus zur Menüschaltfläche zurück. Die Fußzeile enthält 48 × 48 px große Pfeiltasten mit zugänglichen Beschriftungen, eine Positionsanzeige und eine kompakte Aktualisieren-Schaltfläche. Originaldateien, Freigaberechte und Akkordanker verwenden die bestehenden Pfade.

## Öffentliche Setlisten-Links

`SetlistShareService` verwaltet anonyme, widerrufbare Lese- und Bearbeitungslinks für genau eine Setliste. `SetlistShareStore` speichert ausschließlich SHA-256-Tokenhashes und Freigabe-Metadaten. `PublicSetlistController` erbt von Nextclouds `PublicShareController`; `PublicTemplateResponse` lädt dieselben lokalen App-Assets. Private OCS-Endpunkte verwalten eigene Links; öffentliche JSON-Routen verwenden den Token als eingeschränkte Zugriffsberechtigung. Öffentliches PUT bleibt CSRF-geschützt und übernimmt die bestehende revisionierte Schreibtransaktion.

Jeder öffentliche Abruf prüft den aktiven Ersteller, Nextclouds Freigaberichtlinien, Ablauf und dessen aktuellen Bibliotheks-Mount. READ + SHARE sind erforderlich, bei Bearbeitungslinks zusätzlich UPDATE. Die globale Benutzersitzung wird nicht verändert. `SongService::shared()` darf erst nach dieser Prüfung aufgerufen werden: Sie verlangt die passende Bibliotheks-ID, ein direkt enthaltenes lesbares/teilbares File und liefert keine Lied-Schreibberechtigung. Die Song-ID muss in der aktuellen Setliste enthalten sein. Gastbearbeitung kann vorhandene Positionen ändern, entfernen und enthaltene Lieder wiederholen, aber keine beliebigen Bibliothekslieder ergänzen.

`main.ts` wählt anhand des serverseitig ausgegebenen Tokenattributs `PublicSetlistApp.vue`. `Setlists.vue` und `PerformanceView.vue` verwenden für Gäste die validierte öffentliche API aus `shareApi.ts`. Private Bibliotheksabfragen und Verwaltungsaktionen stehen dort nicht zur Verfügung. Die öffentliche Seite besitzt eine eigene scrollbare Oberfläche innerhalb des Nextcloud-Templates. Die Akkorddarstellung bleibt unverändert. Bedienung, Richtlinien und Endpunkte: [SHARING.md](SHARING.md).

## Weitere Phasen

Der Funktionsumfang von Phase 5 ist abgeschlossen. Phase 6 umfasst Geräte- und Freigabetests, Sicherheitsprüfung und Store-Veröffentlichung. PWA und echte Offline-Synchronisation bleiben spätere Funktionen.

Verwendete öffentliche OCP-Schnittstellen wurden gegen die installierten Nextcloud-35-Quellen und OCP-35-Testtypen geprüft. Offizielle Grundlagen: [Dateisystem](https://docs.nextcloud.com/server/stable/developer_manual/basics/storage/filesystem.html), [Migrationen](https://docs.nextcloud.com/server/stable/developer_manual/basics/storage/migrations.html), [Datenbank](https://docs.nextcloud.com/server/stable/developer_manual/basics/storage/database.html). Tatsächliche Tests und Grenzen: [VALIDATION.md](VALIDATION.md).
