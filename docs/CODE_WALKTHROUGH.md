# Den Songbook-Code Schritt für Schritt verstehen

Das Programm besteht aus zwei Teilen: Vue läuft im Browser und zeigt die Oberfläche. PHP läuft innerhalb von Nextcloud und prüft Rechte, liest Dateien und speichert den Metadatenindex.

1. **Nextcloud erkennt die App.** [appinfo/info.xml](../appinfo/info.xml) beschreibt Name, Version, Lizenz und unterstützte Nextcloud-Version. Der Navigationseintrag öffnet Songbook.

2. **Die Anfrage bekommt eine zuständige Methode.** [appinfo/routes.php](../appinfo/routes.php) ordnet URLs einem Controller zu. Die Hauptseite führt zu `PageController::index()`, die Liedliste zu `LibraryController::songs()`.

3. **Die Seite lädt die Oberfläche.** [PageController.php](../lib/Controller/PageController.php) liefert die Vorlage [main.php](../templates/main.php). Sie bindet die gebauten JavaScript-/CSS-Dateien ein und enthält den leeren Bereich `songbook-app`.

4. **Vue füllt diesen Bereich.** [src/main.ts](../src/main.ts) startet [App.vue](../src/App.vue). Die App fragt zuerst Status und zugängliche Bibliotheken ab. Erst nach erfolgreicher Antwort zeigt sie Inhalte. `ref` speichert veränderliche Werte wie die Auswahl; `computed` berechnet daraus die aktuelle Bibliothek.

5. **Du wählst einen Ordner aus.** [LibrarySettings.vue](../src/components/LibrarySettings.vue) zeigt die erreichbaren Ordner und sendet Name und Ordner-ID an die API. Es wird kein Ordner automatisch zur Bandbibliothek. Freigaben werden weiterhin in Nextcloud Dateien vergeben.

6. **Der API-Client übersetzt Klicks in HTTP-Anfragen.** [libraryApi.ts](../src/services/libraryApi.ts) baut die URL, übergibt Parameter und kontrolliert die OCS-Antwort. TypeScript beschreibt deren Form; zusätzliche Laufzeitprüfungen erkennen fehlerhafte Serverantworten. Ein `AbortController` verwirft überholte Anfragen.

7. **PHP prüft jede Anfrage.** [LibraryController.php](../lib/Controller/LibraryController.php) validiert Typen und IDs und ruft die zuständigen Services auf. Nextcloud erledigt Anmeldung und CSRF-Schutz. [PermissionService.php](../lib/Service/PermissionService.php) prüft den Ordner aus der Sicht des angemeldeten Benutzers. Die Kenntnis einer fremden ID reicht nicht zum Zugriff.

8. **Die Bibliothek verbindet Dateien und Index.** [LibraryService.php](../lib/Service/LibraryService.php) verwaltet Ordnerreferenzen. [Catalog.php](../lib/Db/Catalog.php) speichert Bibliotheks- und Songmetadaten mit parametrisierten Datenbankabfragen. Die [Migration](../lib/Migration/Version000200Date20261113000000.php) legt die Tabellen an. Eine Song-ID gehört zur App; eine Datei-ID gehört zum Nextcloud-Dateisystem.

9. **Der Import bewahrt das Original.** [chordProImport.ts](../src/services/chordProImport.ts) prüft die lokale Datei. [ChordProService.php](../lib/Service/ChordProService.php) prüft sie erneut auf dem Server und liest nur Titel, Interpret und Tonart aus. [ImportWriter.php](../lib/Service/ImportWriter.php) legt die Datei unter einer Sperre ausschließlich neu an. Bestehende Namen werden abgewiesen. BOM, Zeilenenden, Akkorde und unbekannte Direktiven bleiben erhalten.

10. **Die Liste liest nur erreichbare Dateien.** [SongService.php](../lib/Service/SongService.php) vergleicht den aktuellen Ordner mit dem Index, filtert die Suche und sortiert Ergebnisse. Beim Öffnen liest er den aktuellen Quelltext. [SongLibrary.vue](../src/components/SongLibrary.vue) öffnet dafür den Editor mit Liedblattansicht.

11. **Änderungen in Nextcloud Dateien werden berücksichtigt.** [Application.php](../lib/AppInfo/Application.php) registriert [FileChangedListener.php](../lib/Listener/FileChangedListener.php). Schreiben, Umbenennen und Löschen markieren den Index zur erneuten Prüfung. Zusätzlich prüft jeder Listenabruf den echten Ordner; ein veralteter Index gewährt niemals Zugriff.

12. **Der Parser zerlegt die Vorschau.** [parse.ts](../src/chordpro/parse.ts) erkennt Metadaten und Abschnitte. Bei `Mu[C]sik` hält er den Akkord C am Beginn von „sik“ fest. Teile desselben Wortes bleiben beim Umbruch zusammen. [SongSheet.vue](../src/components/SongSheet.vue) zeigt Akkord und zugehörigen Text in derselben CSS-Rasterspalte. Es werden keine geschätzten Leerzeichen zum Ausrichten eingefügt.

13. **Der Editor bewahrt den Quelltext.** [SongEditor.vue](../src/components/SongEditor.vue) hält Original und Entwurf getrennt und berechnet die Vorschau live. [source.ts](../src/chordpro/source.ts) bewahrt BOM und das Zeilenende-Format beim Speichern; unveränderte Quellen und Originalexport bleiben bytegleich. Unbekannte Direktiven werden nicht aus einem Parserbaum zurückgeschrieben. [DraftGuard.vue](../src/components/DraftGuard.vue) fragt vor dem Verwerfen ungespeicherter Änderungen nach.

14. **Die Revision schützt andere Bearbeiter.** Beim Öffnen liefert PHP einen Hash der Originaldatei. [SongWriter.php](../lib/Service/SongWriter.php) vergleicht diesen beim Speichern mit der aktuellen Datei unter einer exklusiven Nextcloud-Sperre. Abweichungen ergeben HTTP 409. Der Entwurf bleibt im Browser erhalten; der Nutzer kann ihn herunterladen und den neuen Serverstand laden. Der Export liest erneut die berechtigte Originaldatei und erzeugt daraus einen Download.

15. **Tests und Build sichern den Ablauf ab.** [tests/frontend](../tests/frontend) prüft Vue-Verhalten, Import und API-Antworten. [tests/php](../tests/php) prüft Metadaten, Rechte und Fehlerfälle. [tests/integration](../tests/integration) verwendet echte Nextcloud-Konten und Freigaben. [vite.config.ts](../vite.config.ts) erzeugt die Browserdateien und Lizenzhinweise. Der [CI-Workflow](../.github/workflows/ci.yml) führt diese Prüfungen auf GitHub aus.

Der wichtigste Zusammenhang: Die ChordPro-Datei ist das Original. Der Datenbankindex beschleunigt die Übersicht. Nextcloud entscheidet über die Berechtigungen.

## Phase 4: Vom Setlistenentwurf zur gemeinsamen Ansicht

1. Die neue Migration legt Kopf- und Eintragstabelle an. Ein Lied wird über `song_id` referenziert; jede Wiederholung erhält eine eigene Eintrags-ID und Notiz.
2. `SetlistController` nimmt die sechs OCS-Endpunkte entgegen. Nextcloud prüft Anmeldung und CSRF, `SetlistInput` prüft IDs, Namen und Eintragslisten.
3. `SetlistService` löst den Bibliotheksordner aus der Sicht des aktuellen Benutzers auf. READ erlaubt Ansehen, UPDATE erlaubt Setlistenänderungen. Neue Liedreferenzen müssen zur selben Bibliothek gehören und aktuell lesbar sein.
4. `SetlistStore::snapshot()` lädt Kopf und Einträge in einer gemeinsamen Abfrage. So stammen Revision und Reihenfolge aus demselben Datenbankstand.
5. Beim Speichern beginnt eine Transaktion mit dem Vergleich der alten Revision. Stimmen ID und Revision, wird die Revision erhöht und die Eintragsfolge ersetzt. Vorhandene Eintrags-IDs bleiben erhalten. Ein Fehler rollt alles zurück; eine bereits veränderte Revision ergibt HTTP 409.
6. `setlistApi.ts` validiert Antworten, einschließlich eindeutiger Eintrags-IDs und lückenloser Positionen. `Setlists.vue` verwaltet den Entwurf, Drag-and-drop, Pfeilschaltflächen und Notizen. Erst „Setliste speichern“ schreibt den gemeinsamen Stand.
7. Das Liedblatt liest die Originaldatei über die bestehende Song-API und verwendet `SongSheet.vue`. Es existiert kein zweiter Parser und keine zweite Liedkopie. Beim Sortieren bleibt die geöffnete Position über ihren lokalen Schlüssel ausgewählt.
8. `DraftGuard.vue` schützt das Verlassen eines ungespeicherten Setlistenentwurfs ebenso wie beim Editor. Konflikte verändern den lokalen Entwurf nicht.

## Phase 5: Von der Setliste zur Auftrittsansicht

1. `Setlists.vue` erlaubt „Auftritt starten“, sobald eine gespeicherte, unveränderte Setliste mit Liedern geöffnet ist. Die ausgewählte Eintrags-ID wird an `PerformanceView.vue` übergeben.
2. `PerformanceView.vue` lädt den gespeicherten Stand erneut und öffnet einen modalen HTML-Dialog. Dadurch bleiben die darunterliegenden Bearbeitungsfelder inaktiv. Die Ansicht selbst hat keine Schreibfunktion.
3. `index` bezeichnet die aktuelle Position, `current` berechnet daraus Liedreferenz und Notiz. Vor-/Zurück-Schaltflächen, Positionsauswahl und Pfeiltasten rufen dieselbe Ladefunktion auf.
4. `showSong()` bricht die vorige Anfrage ab, entfernt das vorige Liedblatt und lädt die neue Originaldatei. Nur die jüngste noch gültige Antwort darf angezeigt werden. Ein Fehler erhält Navigation und Wiederholungsmöglichkeit.
5. Die vorhandene `SongSheet.vue` rendert den Text. `--songbook-stage-font` verändert seine Größe; Akkord und zugehöriger Text bleiben in derselben Rasterspalte. Local Storage enthält nur diese Schriftgrößenpräferenz.
6. Die Fullscreen API erweitert auf Wunsch den inneren Anzeigebereich auf den Bildschirm. Ohne Unterstützung oder nach Ablehnung bleibt der Dialog nutzbar. Beim Beenden werden offene Anfragen abgebrochen, eigenes Vollbild verlassen und der Dialog geschlossen.
