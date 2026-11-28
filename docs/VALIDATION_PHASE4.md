# Prüfbericht – Phase 4

Stand: **27.11.2026**, Songbook **0.4.0-dev4**. Gemeinsame Setlisten mit CRUD, wiederholten Liedreferenzen, Sortierung, Notizen, Liedansicht und Konfliktprüfung sind implementiert. Frühere Berichte: [Phase 1](VALIDATION_PHASE1.md), [Phase 2](VALIDATION_PHASE2.md), [Phase 3](VALIDATION_PHASE3.md).

## Umgebung und Prüfungen

Lokale Nextcloud 35.0.2, PHP 8.5.12, SQLite; Compose-Projekt `songbook-dev` auf Port 8081. Node 24, Vue 3.5.45, Nextcloud Vue 9.14.1, Vite 7.3.8, Vitest 4.1.12 und PHPUnit 11.5.58. Keine neuen Laufzeitabhängigkeiten. Wolkensicher wurde nicht verändert.

| Prüfung | Ergebnis |
| --- | --- |
| Frontend-Tests | **64 bestanden**, zehn Testdateien |
| PHP-Unit-Tests | **65 bestanden**, 218 Assertions |
| HTTP-Grundtests | **6 bestanden**, Anmeldung, Assets, CSRF einschließlich Setlisten-POST/PUT/DELETE |
| Bibliotheks-/Editor-Integration | **18 bestanden**, bestehende Funktionen weiterhin nutzbar |
| Setlisten-Integration | **8 bestanden**, echte Benutzerfreigaben und konkurrierende Anfragen |
| ESLint ohne Warnungen, TypeScript, Produktionsbuild | Erfolgreich |
| PHP-Syntax und Composer-Konfiguration | Erfolgreich |
| Offizielles App-Metadatenschema | Gültig |
| Composer-Audit | Keine gemeldeten Sicherheitslücken |
| npm-Audit mit Schwelle `high` | Exit 0; weiterhin 16 moderate, keine hohen/kritischen Befunde |

Insgesamt **161 unterschiedliche automatisierte Tests**. Die Bibliotheks-, HTTP- und Setlisten-Integration wurde am 26.11., die abschließende Frontend-/Browserprüfung am 27.11. ausgeführt. GitHub Actions führt dieselben Suiten auf einer frischen Nextcloud-Installation und PHP-Unit-Tests auf PHP 8.3/8.4/8.5 aus. Das Ergebnis gehört jeweils zum geprüften Commit und ist im Repository einsehbar.

## Setlisten-Prüfschwerpunkte

- Anlegen, Umbenennen, Löschen und beide Update-Endpunkte; gelöschte Setlisten verändern keine Lieddateien.
- Doppelte Songs besitzen unterschiedliche, beim Sortieren stabile Eintrags-IDs und unabhängige Notizen.
- Neue Referenzen außerhalb der Bibliothek und fremde Eintrags-IDs werden abgewiesen. Ungültige Listen speichern auch den neuen Namen nicht.
- Zwei gleichzeitige Updates derselben Revision: genau ein HTTP 200 und ein HTTP 409, kein gemischter Stand. Veraltetes Löschen wird ebenfalls abgewiesen.
- READ erlaubt Ansehen; READ + UPDATE erlaubt Änderungen ohne CREATE. Leser, Außenstehende und nachträglich entzogene Freigaben werden serverseitig geprüft.
- Geänderte Originaldateien erscheinen in mehreren Setlisten aktuell. Gelöschte Dateien behalten ihre Position und Notiz, geben aber keine alten Metadaten preis.
- Frontend: Konfliktentwurf bleibt erhalten, Navigation fragt nach, verspätete Liedantwort überschreibt keine neuere Auswahl, Maus-/Pointer-Sortierung und Ablegen außerhalb der Liste, Löschbestätigung und Revisionsübergabe.

## Browserprüfung

Eigene synthetische Testbibliothek mit zwei selbst verfassten Liedern. Im In-App-Browser geprüft: Setliste anlegen, denselben Song zweimal hinzufügen, separate Notizen, Pfeilschaltflächen, Ziehen am Griff, Speichern und Wiederöffnen, Entwurf behalten/verwerfen, vorheriges/nächstes Lied und positionsbezogene Notizen.

Desktop bei 1440 × 1100, Tablet bei 768 × 1024. Die Tabletprüfung des Testliedblatts ergab für alle vier Akkordanker **0 px** horizontale Abweichung vom Textanker; Dokumentbreite und Scrollbreite jeweils **768 px**. Die bestehende Akkorddarstellung wird unverändert wiederverwendet. Nachweise: [Setliste am Desktop](screenshots/phase4-setlist-desktop.jpg), [Liedblatt am Tablet](screenshots/phase4-setlist-tablet.jpg).

Es wurden keine physischen iPads/Android-Geräte getestet. Pointer-Ereignisse unterstützen Maus, Stift und Touch; die beschrifteten Pfeilschaltflächen bleiben die Tastatur-/Touch-Alternative. Ein unter sehr schnellen Dialogwechseln beobachteter Fokusfehler der Nextcloud-Komponente wird bei den weiteren Gerätetests mitbeobachtet; die geprüften Abbrechen-/Verwerfen-Aktionen funktionierten.

## Behobene Probleme und Grenzen

- SQLite unterstützt die ursprünglich verwendete `SELECT FOR UPDATE`-Lesesperre nicht. Kopf und Einträge werden jetzt in einer einzigen konsistenten LEFT-JOIN-Abfrage geladen. Schreibtransaktionen prüfen weiterhin zuerst die Revision.
- HTML-Drag-and-drop reagierte im eingebetteten Browser nicht zuverlässig. Die Griffe verwenden jetzt Pointer Capture, kennzeichnen das Ziel und ändern erst beim Loslassen die Reihenfolge. Ablegen außerhalb oder Abbruch übernimmt keine neue Reihenfolge.
- Das Liedblatt wird nach dem vollständigen Laden in den sichtbaren Bereich gescrollt. Dadurch bleibt es auch unter einer längeren Setliste erreichbar.
- Parallel laufende Testkonten-Verwaltung löste einmal eine SQLite-Sperre bei Anmeldung/Provisionierung aus. Die Suiten wurden danach getrennt erfolgreich ausgeführt. CI führt sie nacheinander aus; der bewusste gleichzeitige Setlisten-Schreibtest bleibt enthalten.
- Der Nextcloud-Upgrade meldet weiterhin zwei bestehende fehlende Core-Indizes (`oc_job_classes_registry`, `oc_federated_invites`), keine fehlenden Songbook-Indizes.

Die Testkonten, synthetischen Prüfsetlisten und Browser-Testdateien wurden nach Prüfung entfernt; nicht erreichbare Bibliotheks-/Songindex-Metadaten können verbleiben. Bandlieder und vom Benutzer angelegte Setlisten wurden nicht für Schreibtests verwendet. Öffentliche Screenshots enthalten nur synthetische Texte.

MariaDB/PostgreSQL, Gruppenordner-ACLs, externe Speicher und Verschlüsselung brauchen eigene Integrationsfreigaben. Der Datenbankcode verwendet die öffentliche Nextcloud-Abstraktion; dies ersetzt keine ausgeführten Tests auf weiteren Datenbanken. Die bisherigen Dateischreibgrenzen stehen im Phase-3-Bericht. Entwürfe sind nicht dauerhaft im Browser gesichert. Vollbild, Schriftgrößensteuerung und Auftrittsmodus gehören zu Phase 5. Signierung und App-Store-Veröffentlichung bleiben offen.

GitHub Actions für Phase 4: [Run 45991225415](https://github.com/andrewiens/Nextcloud-songbook/actions/runs/45991225415), Commit `8d3cea214f3f302c3c5e459776c4da98bac126e2`: alle vier Jobs erfolgreich, einschließlich PHP 8.3/8.4/8.5 und frischer Nextcloud-Integration.
