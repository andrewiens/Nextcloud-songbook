# Prüfbericht – Öffentliche Setlisten-Links

Stand: **28.11.2026**, Songbook **0.5.1-dev2**. Die Erweiterung **Setliste teilen** ist lokal implementiert und geprüft. Sie erstellt getrennte Links zum Ansehen und Bearbeiten ohne Nextcloud-Anmeldung. Bedienung und Grenzen: [SHARING.md](SHARING.md). Der abgeschlossene Tablet-/Auftrittsmodus ist im [Phase-5-Bericht](VALIDATION_PHASE5.md) dokumentiert.

## Automatisierte Prüfungen

Nextcloud **35.0.2**, PHP **8.5.12**, SQLite und Node **24** in der lokalen Docker-Umgebung. Die App wurde von 0.5.0-dev3 über 0.5.1-dev auf 0.5.1-dev2 aktualisiert; die neue Freigabe-Tabelle wurde erfolgreich angelegt. Keine neuen Paketabhängigkeiten.

| Prüfung | Ergebnis |
| --- | --- |
| Frontend/Vitest | **90 Tests bestanden**, 13 Dateien |
| PHP/PHPUnit | **81 Tests bestanden**, 356 Assertions |
| HTTP: Anmeldung, Assets, CSRF | **6 Tests bestanden** |
| Bibliothek und Liededitor | **18 Tests bestanden** |
| Authentifizierte Setlisten | **8 Tests bestanden** |
| Anonyme Freigaben | **8 Tests bestanden** |
| ESLint mit `--max-warnings=0`, TypeScript, Produktionsbuild | Erfolgreich |
| PHP-Syntax und Composer-Metadaten | Erfolgreich |
| Composer-Audit | Keine gemeldeten Sicherheitslücken |
| npm-Audit mit `--audit-level=high` | Erfolgreich; 16 moderate Befunde im bestehenden Abhängigkeitsbaum |
| `git diff --check` | Erfolgreich |

Insgesamt **211 unterschiedliche Tests**. Integrationssuiten liefen nacheinander gegen die echte lokale Nextcloud. Die vorhandene [GitHub-Actions-Pipeline](https://github.com/andrewiens/Nextcloud-songbook/actions/workflows/ci.yml) wurde um die anonyme Freigabesuite erweitert; sie prüft außerdem PHP 8.3/8.4/8.5 und eine frische Nextcloud-Installation.

Die neuen Prüfungen bestätigen:

- Öffentliche Seite und enthaltene Lieddateien sind ohne Anmeldung lesbar. JSON-Antworten verwenden `no-store` und `no-referrer`.
- Ansichtslinks verweigern PUT; ohne CSRF-Token scheitern auch Schreibzugriffe über Bearbeitungslinks. Gäste können keine Freigaben verwalten oder Originaldateien ändern.
- Ein privates Lied aus derselben Bibliothek, das nicht in der Setliste steht, bleibt unerreichbar. Entfernen aus der Liste beendet auch den Zugriff auf dieses Lied über den Link.
- Gaständerungen an Name, Reihenfolge, Notizen und wiederholten Liedern werden gemeinsam gespeichert. Zwei konkurrierende Schreibzugriffe liefern genau einen Erfolg und einen Konflikt; Liedbytes bleiben unverändert.
- Fremde Positions-IDs, doppelte Positions-IDs und neu eingeschleuste private Lieder werden ohne Teiländerung abgewiesen.
- Widerruf, fehlendes SHARE, entzogener Mount und Löschen der Setliste sperren die Freigabe. Nur der Ersteller verwaltet die eigenen Links.
- PHP-Tests prüfen zusätzlich SHA-256 statt Klartexttoken in der Speicherung, Ablauf, nachträglich verschärfte Ablaufregeln, deaktivierte Konten, gesperrte öffentliche Links, Passwortpflicht und entzogene UPDATE-Rechte. Eigene Links bleiben trotz gesperrter Neuerstellung widerrufbar.
- Frontend-Tests prüfen sichere Voreinstellungen, Antwortvalidierung, öffentliche API-Auswahl, ausgeblendete private Verwaltungsaktionen, Fehlerfälle und das Entfernen veralteter Liedinhalte nach Zugriffsverlust.

## Browserprüfung

Die Prüfung verwendete ausschließlich eine gesonderte Bibliothek mit selbst verfassten Testliedern. Keine vorhandene Band-Setliste wurde bearbeitet oder öffentlich freigegeben. Browserprüfung im eingebetteten Browser; die HTTP-Tests verwendeten zusätzlich echte Gast-Cookie-Sitzungen ohne Kontenanmeldung.

| Ansicht | Beobachtetes Ergebnis |
| --- | --- |
| Freigabedialog, 1280 × 720 | Auswahl von Rechten und Dauer; Link erstellen, kopieren, erneut öffnen und widerrufen erfolgreich |
| Öffentliche Bearbeitung, 768 × 1024 | Notiz gespeichert, Position umgeordnet, Erfolgsmeldung und Änderung im Ansichtslink bestätigt; vollständige Seite scrollbar |
| Öffentliche Leseansicht, 768 × 1024 | Drei Positionen mit Notizen sichtbar; keine Schreib- oder privaten Bibliotheksaktionen |
| Öffentlicher Auftritt, 768 × 1024 | Navigation, aktuelle Notiz, 52 Akkordanker mit **0 px** horizontaler Abweichung; Schaltflächen mindestens **48 px** hoch |
| Öffentliche Lese-/Auftrittsansicht, 360 × 800 | Kein horizontaler Überlauf; alle 52 Akkordanker weiterhin **0 px** Abweichung |
| Widerruf und erneutes Öffnen | Nextcloud meldet „Freigabe nicht gefunden“ |

Nachweise: [Dialog](screenshots/sharing-dialog.jpg), [Tablet-Leseansicht](screenshots/sharing-read-tablet.jpg), [Tablet-Bearbeitung](screenshots/sharing-edit-tablet.jpg), [Öffentlicher Auftritt](screenshots/sharing-performance-tablet.jpg), [Schmales Display](screenshots/sharing-read-phone.jpg).

Die erste öffentliche Ansicht erbte einen dekorativen Hintergrund und eine begrenzte Flex-Breite aus dem Nextcloud-Template. Längere Inhalte waren abgeschnitten. Die finale CSS-Regel gibt dieser App eine eigene, volle Breite mit Theme-Hintergrund und vertikalem Scrollen. Die gemessene Inhaltsbreite blieb bei 768 beziehungsweise 360 px innerhalb des Viewports.

Alle Browser-Testlinks wurden widerrufen. Die synthetische Testsetliste und ihre Dateien wurden entfernt. Integrationstestkonten und deren Dateien wurden ebenfalls entfernt. Unerreichbare Metadaten der Testbibliotheken können im Index verbleiben.

## Verbleibende Grenzen

Die Bildschirmgrößenprüfung ersetzt keine physischen iPad-/Android-Tests. Vollbildverhalten und weitere Speicher-/Datenbanksysteme benötigen weiterhin die Phase-6-Freigabe. Bereits gelesene Inhalte können nach Widerruf beim Empfänger bleiben; erneute Zugriffe werden gesperrt. Die App bietet keine Offline-Synchronisation.

Der npm-Audit meldet moderate Befunde einschließlich indirekt betroffener Pakete zu [minimatch GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) und [glob GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4). Der bestehende Lockfile-Paketbestand wurde für diese Funktion nicht verändert. npm schlägt zur vollständigen Bereinigung unter anderem eine erzwungene Änderung von Nextcloud Vue vor; ein separates, geprüftes Abhängigkeitsupdate bleibt offen. Der erfolgreiche High-Severity-Prüfschritt bedeutet deshalb nicht, dass der Paketbaum befundfrei ist.

Ein Link mit `localhost` oder `127.0.0.1` ist nur auf seinem jeweiligen Gerät erreichbar. Der Freigabedialog weist darauf hin; für Tablets muss die tatsächlich erreichbare Nextcloud-Adresse verwendet werden. Die Freigabefunktion ändert keine Netzwerk- oder TLS-Einstellungen. Die lokale Umgebung enthält daneben separat vorbereitete HTTPS-/Docker-Anpassungen; diese gehören nicht zu dieser Freigabeänderung oder ihrem GitHub-Prüfumfang.

Das Upgrade meldet weiterhin zwei bereits vorhandene fehlende Nextcloud-Core-Indizes (`oc_job_classes_registry`, `oc_federated_invites`), keine fehlenden Songbook-Indizes. Signierung, Store-Veröffentlichung und produktiver Betrieb bei Wolkensicher sind nicht erfolgt.
