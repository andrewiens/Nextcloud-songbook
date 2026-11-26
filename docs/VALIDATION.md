# Prüfbericht – Phase 3

Stand: **26.11.2026**, Songbook **0.3.0-dev3**. Parser, Liedblatt, Editor, Erstellen, Speichern, Export und Konfliktprüfung sind lokal implementiert und geprüft. Dies ist eine Entwicklungsstufe; Setlisten, Auftrittsmodus und Store-Veröffentlichung folgen später. Frühere Berichte: [Phase 1](VALIDATION_PHASE1.md), [Phase 2](VALIDATION_PHASE2.md).

## Umgebung

Nextcloud 35.0.2, PHP 8.5.12 und SQLite im Compose-Projekt `songbook-dev` auf Port 8081. Node 24, Vue 3.5.45, Nextcloud Vue 9.14.1, Vite 7.3.8, Vitest 4.1.12, PHPUnit 11.5.58. Keine neuen Laufzeitabhängigkeiten. Die Produktionsinstanz bei Wolkensicher wurde nicht verändert.

## Ausgeführte Prüfungen

| Prüfung | Ergebnis |
| --- | --- |
| Frontend-Tests | **53 bestanden**, acht Testdateien |
| PHP-Tests | **42 bestanden**, 148 Assertions |
| HTTP-Grundtests | **6 bestanden**, einschließlich CSRF für POST/PUT |
| Bibliotheks-/Editor-Integration | **18 bestanden**, vier echte Konten mit Freigaben |
| Ergänzte native Versionsprüfung | Originalbytes nach Bearbeitung durch Freigabe-Benutzer über Versions-WebDAV wiedergefunden; betroffener Integrationstest erneut bestanden |
| ESLint, keine Warnungen erlaubt | Erfolgreich |
| TypeScript-Prüfung | Erfolgreich |
| Produktionsbuild | Erfolgreich; JavaScript, CSS und Lizenztexte erzeugt |
| PHP-Syntaxprüfung | Erfolgreich |
| Composer-Konfiguration und Audit | Gültig; keine gemeldeten Sicherheitslücken |
| Offizielles App-Metadatenschema | `info.xml` gültig |
| npm-Audit mit Schwelle `high` | Exit 0; **16 moderate**, keine hohen/kritischen Befunde |
| `git diff --check` | Erfolgreich |

Damit bestehen **119 unterschiedliche automatisierte Tests**. Prüfschwerpunkte:

- Akkorde an exakten Textoffsets, auch mitten im Wort, mit Umlauten, Slash-Akkorden, führenden/mehrfachen Leerzeichen und Rhythmuszeichen.
- Unbekannte Direktiven, BOM und CRLF bleiben im Original erhalten; HTML wird nicht ausgeführt.
- Zwei gleichzeitige Speicheranfragen mit derselben Revision erzeugen genau einen Gewinner. Externe WebDAV-Änderungen werden nicht von veralteten Entwürfen überschrieben.
- Leser/Außenstehende können nicht schreiben. UPDATE-Rechte ohne CREATE-Rechte erlauben das Bearbeiten, aber keine Neuerstellung.
- Kürzere neue Inhalte hinterlassen keine alten Dateireste. Alte Revisionen, ersetzte Datei-IDs, fehlender Platz und deaktivierte Dateisperrung werden abgewiesen.
- Ein simulierter Storage-Fehler nach einem partiellen Schreibvorgang stellt die Originalbytes wieder her.
- Speicherfehler und Rechteentzug erhalten den lokalen Entwurf. Navigation fragt nach; eine verzögert gestartete Suche kann einen neuen Entwurf nicht schließen.

Die HTTP-Grundtests wurden am 21./22.11., die abschließenden Frontend-, PHP- und Editor-Tests am 26.11. ausgeführt. GitHub Actions prüft zusätzlich PHP 8.3/8.4/8.5 sowie eine frische Nextcloud-Installation; das Ergebnis ist beim jeweiligen Commit im Repository einsehbar.

## Browserprüfung

Im In-App-Browser: neues Testlied erstellen, Live-Vorschau, Speichern, Originalexport, Download eines Konfliktentwurfs, aktueller Serverstand nach Konflikt, erneutes Speichern und Schutzdialog bei Navigation/Bibliothekswechsel. Downloadbytes wurden mit dem jeweiligen Quelltext verglichen. Die abgefragte Konsole enthielt keine JavaScript-Fehler.

Desktop-Editor bei 1440 × 1100: 11 Akkordanker des synthetischen Testtexts, maximale horizontale Abweichung zum zugehörigen Textanker **0 px**, lange Testzeile auf drei Anzeigezeilen. Tablet-Liedblatt bei 768 × 1024: ebenfalls **0 px**, dieselbe Zeile auf zwei Anzeigezeilen, kein horizontaler Dokumentüberlauf. Die zwei bereitgestellten Dateien wurden zusätzlich gelesen und visuell geprüft: 56 bzw. 63 Akkordanker, jeweils 0 px Abweichung in den geprüften Ansichten.

Nachweise: [Desktop-Editor](screenshots/phase3-editor-desktop.jpg), [Tablet-Liedblatt](screenshots/phase3-sheet-tablet.jpg). Die veröffentlichten Screenshots und Testfälle enthalten ausschließlich synthetischen Text. Keine physischen iPads oder Android-Geräte getestet.

## Daten und Bereinigung

Der ausdrücklich gewünschte Ordner „Lieder“ ist in der lokalen App verbunden. Schreibtests nutzten ausschließlich temporäre Konten oder eine eigene Testbibliothek. Die vorhandenen Banddateien wurden nicht als Schreibtest verwendet oder zurückgesetzt. Eine Bestandsdatei weicht beim abschließenden Prüfsummenvergleich um ein Byte vom ersten Lesestand ab (Dateizeit 21.11.); diese zwischenzeitliche Änderung wurde belassen. Deshalb wird keine unveränderte Prüfsumme für beide Bestandsdateien behauptet.

Temporäre Konten und ihre Dateien, der Browser-Testordner sowie die zusätzliche wegwerfbare CI-Prüfinstanz wurden entfernt. Nicht mehr erreichbare Testmetadaten können im erneuerbaren Index verbleiben. Die eigentliche Entwicklungsinstanz bleibt erhalten.

## Behobene Probleme und Grenzen

- Der anfängliche native Bestätigungsdialog erwies sich im Browser-Test als unzuverlässig. Ein sichtbarer Nextcloud-Dialog schützt jetzt das Verlassen des Editors; Abbrechen und Verwerfen wurden geprüft.
- Änderungen am Frontend erhielten eine neue App-Entwicklungsversion, damit Nextcloud einen neuen Asset-Cache-Schlüssel ausliefert.
- Der Versionsvergleich verwendet einen Inhaltshash unter nativer Dateisperre. Ein ETag allein wäre bei raschen Änderungen nicht ausreichend.
- Der lokale Nextcloud-Upgrade meldet weiterhin zwei fehlende Core-Indizes (`oc_job_classes_registry`, `oc_federated_invites`), keine fehlenden Songbook-Indizes. Die Funktionstests sind bestanden; diese Core-Meldung bleibt gesondert zu prüfen.

Externe Speicher, Verschlüsselung, Gruppenordner-ACLs, zusätzliche Storage-Wrapper und MariaDB/PostgreSQL benötigen eigene Integrationstests. Der Schreibpfad ist keine gegen Prozess-/Systemausfall atomare Transaktion. Bei anhaltendem Speicherfehler kann auch der Wiederherstellungsversuch scheitern. Entwürfe werden nicht dauerhaft im Browser gespeichert; erzwungenes Schließen kann sie verlieren. Gemischte Zeilenenden werden nach einer Textänderung auf die zuerst erkannte Art vereinheitlicht. Die vollständige ChordPro-Spezifikation, PDF-Export und Offline-Modus sind nicht implementiert.

Die 16 moderaten npm-Befunde betreffen transitive Werkzeuge/Nextcloud-Abhängigkeiten. Ein erzwungenes Downgrade wurde nicht vorgenommen. Vor einem Produktionsrelease neu bewerten. App-ID-Registrierung, Signierung und Store-Freigabe stehen weiterhin aus.
