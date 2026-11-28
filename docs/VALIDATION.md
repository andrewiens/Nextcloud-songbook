# Prüfbericht – Phase 5

Stand: **28.11.2026**, Songbook **0.5.0-dev3**. Der erste Tablet-/Auftrittsmodus ist lokal implementiert. Phase 4 ist abgeschlossen; ihr letzter Commit `8d3cea214f3f302c3c5e459776c4da98bac126e2` hat den [vollständigen GitHub-Prüflauf](https://github.com/andrewiens/Nextcloud-songbook/actions/runs/45991225415) erfolgreich bestanden. Historische Berichte: [Phase 1](VALIDATION_PHASE1.md), [Phase 2](VALIDATION_PHASE2.md), [Phase 3](VALIDATION_PHASE3.md), [Phase 4](VALIDATION_PHASE4.md).

## Automatisierte Prüfungen

Unveränderte lokale Umgebung: Nextcloud 35.0.2, PHP 8.5.12 und SQLite im Compose-Projekt `songbook-dev`, Port 8081. Node 24, Vue 3.5.45, Nextcloud Vue 9.14.1, Vite 7.3.8, Vitest 4.1.12. Keine neuen Abhängigkeiten, Backend-Endpunkte oder Migrationen.

| Prüfung | Ergebnis |
| --- | --- |
| Frontend-Tests | **74 bestanden**, elf Testdateien |
| ESLint mit `--max-warnings=0` | Erfolgreich |
| TypeScript | Erfolgreich |
| Produktionsbuild | Erfolgreich; JS 455,78 kB, CSS 54,68 kB vor Komprimierung |
| Lokales App-Upgrade | Erfolgreich auf `0.5.0-dev3` |
| Bestehendes Backend | Unverändert gegenüber dem erfolgreichen Phase-4-Prüflauf: 65 PHP-, 6 HTTP-, 18 Bibliotheks-/Editor- und 8 Setlisten-Tests |

Die neun neuen Tests in `PerformanceView.spec.ts` prüfen Startposition, reine Leseansicht, wiederholte Liedreferenzen mit eigenen Notizen, frische Originaldaten, verspätete Antworten, verlorene Freigaben, erneutes Laden, Schriftgrößengrenzen und Speicherung ausschließlich der Präferenz, Vollbild-Ein-/Ausstieg und Ablehnung, Browser ohne Vollbild sowie Tastatur-/Abbruchverhalten. Ein weiterer Test in `Setlists.spec.ts` prüft den Start für Leser und die Sperre bei ungespeicherten Änderungen.

[GitHub Actions](https://github.com/andrewiens/Nextcloud-songbook/actions) führt für jeden Push sämtliche **171 unterschiedlichen Tests** aus, einschließlich PHP 8.3/8.4/8.5 und echter API-Tests auf einer frischen Nextcloud. Dort werden auch Composer-/npm-Audits, PHP-Syntax und das offizielle Metadatenschema erneut geprüft. Die lokale Phase-5-Prüfung wiederholt die geänderte Frontend-Suite; die Backend-Basis stammt aus dem oben verlinkten vollständigen Phase-4-Lauf. Der Status des jeweiligen Phase-5-Commits ist direkt im Workflow einsehbar.

## Browserprüfung

Eigene synthetische Bibliothek mit zwei selbst verfassten Liedern, drei Setlistenpositionen und einem längeren Lied mit 52 Akkordankern. Keine Bandtexte in öffentlichen Screenshots.

| Ansicht | Ergebnis |
| --- | --- |
| Desktop, 1440 × 1100 | Große Leseansicht mit fester Kopf-/Fußsteuerung, 24 px Schrift |
| Tablet, 768 × 1024 | 40 px Schrift, alle 52 Akkordanker mit **0 px** horizontaler Abweichung; Ansichts- und Scrollbreite 768 px |
| Smartphone, 360 × 800 | 24 px Schrift, alle 52 Akkordanker mit **0 px** Abweichung; Ansichts- und Scrollbreite 360 px; sämtliche sieben Schaltflächen mindestens 48 × 48 px |

Geprüft wurden Start und Rückkehr zur Setliste, korrekte Positionsanzeige, direkte Positionsauswahl, wiederholtes Lied mit Zugaben-Notiz, Vor-/Zurück und Pfeiltasten, Schriftvergrößerung bis 40 px, Scrollen eines langen Lieds und Rücksetzen auf 0 beim Wechsel. Der modale Dialog entfernt die Hintergrundeditoren aus der bedienbaren Ansicht. Beim Beenden per Schaltfläche oder Escape erhält „Auftritt starten“ den Fokus zurück. Die Escape-Korrektur wurde abschließend mit dem Build `0.5.0-dev3` im Browser bestätigt.

Der eingebettete Browser nahm die Vollbildanforderung an und zeigte „Vollbild verlassen“, kehrte danach jedoch selbst zur normalen Ansicht zurück. Der Umschaltzustand wurde entsprechend aktualisiert. Dauerhaftes Betriebssystem-Vollbild muss deshalb zusätzlich in den Zielbrowsern geprüft werden. Die API-Erfolgs-, Fehler- und Fallbackpfade sind automatisiert getestet.

Nachweise: [Desktop](screenshots/phase5-performance-desktop.jpg), [Tablet bei 40 px](screenshots/phase5-performance-tablet.jpg), [Smartphone](screenshots/phase5-performance-phone.jpg).

Die ausschließlich für diese Prüfung erzeugten synthetischen Dateien und die Testsetliste wurden anschließend entfernt. Banddateien und bestehende Benutzer-Setlisten wurden nicht für Schreibtests verwendet.

## Behobene Probleme und verbleibende Grenzen

- Die stärkere CSS-Regel der Nextcloud-Schaltfläche reduzierte anfänglich die vorgesehenen Touchflächen auf 34 px. Die gezielte Regel für die Auftrittsansicht setzt jetzt nachgemessene 48 px durch.
- Lange Navigationsbeschriftungen überlappten bei 360 px. Die sichtbaren Texte „Zurück“ und „Weiter“ behalten vollständige zugängliche Beschriftungen. Die Positionsauswahl bleibt auch bei ausgeblendeter sichtbarer Beschriftung benannt.
- Der eingebettete Browser löste über Escape nicht zuverlässig das native Dialog-Abbruchereignis aus. Die Ansicht behandelt die Taste außerhalb von Browser-Vollbild zusätzlich selbst; doppeltes Schließen ist gesperrt.
- Das Upgrade meldet weiterhin zwei vorhandene fehlende Nextcloud-Core-Indizes (`oc_job_classes_registry`, `oc_federated_invites`), keine fehlenden Songbook-Indizes.

Die Ansicht ist online erforderlich. Reihenfolge und Notizen bleiben während des Auftritts stabil; neu geladene Lieder verwenden aktuelle Originaldateien und Rechteprüfungen. Angezeigte Inhalte werden nicht durch Hintergrund-Polling aktualisiert. Nur die Schriftgrößenpräferenz wird lokal gespeichert. Die genaue Bedienung steht in [PHASE5.md](PHASE5.md).

Die Bildschirmgrößenprüfung ersetzt keine Tests auf physischen iPads/Android-Tablets. Solche Gerätetests einschließlich Touch, Orientierung und dauerhaftem Vollbild sind der nächste Schritt in Phase 5. Die bestehenden Grenzen für weitere Datenbanken, Gruppenordner und externe Speicher bleiben bestehen. Signierung, Store-Veröffentlichung und produktiver Betrieb bei Wolkensicher sind nicht erfolgt.
