# Prüfbericht – Navigation im Auftrittsmodus

Stand: **29.11.2026**, Songbook **0.5.2-dev2**. Die Liedauswahl befindet sich jetzt in einer aufklappbaren Navigation links. Unten wechseln kompakte Pfeile zwischen den Positionen. Die gemeinsame Komponente gilt für angemeldete Nutzer und öffentliche Setlisten-Links. Bedienung: [PHASE5.md](PHASE5.md).

## Automatisierte lokale Prüfungen

Nextcloud **35.0.2**, PHP **8.5.12**, SQLite und Node **24** in der bestehenden Docker-Umgebung. Upgrade auf 0.5.2-dev2 erfolgreich. Keine neuen Paketabhängigkeiten, Backend-Endpunkte oder Migrationen.

| Prüfung | Ergebnis |
| --- | --- |
| Frontend/Vitest | **92 Tests bestanden**, 13 Dateien |
| Davon Auftrittsmodus | **16 Tests bestanden**, einschließlich Menü, mobiler Auswahl, Fokus und Escape |
| ESLint mit `--max-warnings=0` | Erfolgreich |
| TypeScript | Erfolgreich |
| Produktionsbuild | Erfolgreich |
| `git diff --check` | Erfolgreich |

Die neuen Prüfungen unterscheiden wiederholte Liedpositionen samt Notizen, markieren die aktuelle Position und prüfen das automatische Zuklappen auf schmalen Displays. Nach dem Schließen ist das Liedblatt wieder bedienbar und der Fokus kehrt zur Menüschaltfläche zurück. Escape schließt zuerst die Liedliste und anschließend den Auftritt; Pfeiltasten im Menü lösen keinen unbeabsichtigten Liedwechsel aus. Die bestehenden Tests decken weiterhin öffentliche API-Aufrufe, Fehlerfälle, verspätete Antworten, Schriftgröße und Vollbild ab.

Die [GitHub-Pipeline](https://github.com/andrewiens/Nextcloud-songbook/actions/workflows/ci.yml) prüft bei jedem Push außerdem PHP 8.3/8.4/8.5 und die HTTP-Suiten gegen eine frische Nextcloud-Installation. Der gesamte aktuelle Testbestand umfasst **213 unterschiedliche Tests**: 92 Frontend, 81 PHP, 6 HTTP-Grundlagen, 18 Bibliothek/Editor, 8 authentifizierte Setlisten und 8 öffentliche Freigaben. Die PHP-Suite läuft auf jeder der drei PHP-Versionen.

## Browserprüfung

Die Prüfung verwendete ausschließlich die eigene Bibliothek „Navigations-Prüfung“ mit zwei selbst verfassten Liedern und der dreiteiligen Testsetliste „Freitagsprobe“. Vorhandene Lieder und Band-Setlisten wurden nicht verändert. Browserprüfung im eingebetteten Browser mit unterschiedlichen Viewport-Größen.

| Ansicht | Beobachtetes Ergebnis |
| --- | --- |
| Desktop, 1280 × 720 | Linke Navigation mit 280 px Breite; Einträge nutzen die gesamte Listenbreite, aktive Position hervorgehoben; direkte Auswahl lässt die Liste offen |
| Tablet, 768 × 1024 | Navigation überlagert das Liedblatt mit 300 px Breite; verdecktes Liedblatt ist inaktiv; Auswahl schließt das Menü und stellt Fokus sowie Bedienbarkeit wieder her |
| Wechsel Desktop → Tablet | Das bereits geöffnete Menü wechselt ins überlagernde Layout und sperrt das verdeckte Liedblatt |
| Doppelte Liedposition | Position 3 zeigt „Zugabe · Capo 2“ statt der Notiz von Position 1; Weiter-Pfeil am Ende deaktiviert |
| Pfeilnavigation | Korrekte Folge und Notizen, Zurück-Pfeil am Anfang deaktiviert; beide Pfeile und Aktualisieren-Schaltfläche jeweils **48 × 48 px** |
| Escape | Erstes Escape klappt das Menü zu, zweites beendet den Auftritt; Fokus kehrt zu „Auftritt starten“ zurück |
| Schmales Display, 360 × 800 | Kein horizontaler Seiten-/Liedblattüberlauf; alle **52 Akkordanker mit 0 px horizontaler Abweichung** zur zugehörigen Textstelle |
| Öffentlicher Auftritt, 768 × 1024 | Direkter Sprung zur Zugabe, automatisches Zuklappen und Zurück-Pfeil zur zweiten Position erfolgreich |

Nachweise: [Desktop](screenshots/performance-navigation-desktop.jpg), [Tablet](screenshots/performance-navigation-tablet.jpg).

Bei der Browserprüfung wurde eine Kollision mit Nextclouds allgemeinen Schaltflächenstilen korrigiert: Die Menüeinträge füllen nun zuverlässig ihre Zeile. Akkordparser und Liedblatt-Rendering bleiben unverändert. Die synthetische Testsetliste, ihr Ansichtslink und die beiden Testdateien wurden nach der Prüfung entfernt; unerreichbare Bibliotheksmetadaten können im Index verbleiben.

## Grenzen und vorherige Prüfstände

Die Viewport-Prüfung ersetzt keine physischen iPad-/Android-Tests. Gerätefreigabe, Signierung und Veröffentlichung gehören weiterhin zur Phase 6. Die vorhandenen moderaten npm-Audit-Befunde und zwei fehlenden Nextcloud-Core-Indizes sind im vorherigen Bericht dokumentiert. Diese UI-Änderung aktualisiert keine Abhängigkeiten oder Core-Datenbankindizes. Separat vorbereitete lokale HTTPS-/Docker-Anpassungen gehören nicht zu diesem Commit.

Vorherige Prüfstände: [Öffentliche Setlisten-Links, 28.11.2026](VALIDATION_SHARING.md), [Phase 5](VALIDATION_PHASE5.md).
