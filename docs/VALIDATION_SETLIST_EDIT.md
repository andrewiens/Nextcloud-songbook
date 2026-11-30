# Prüfbericht – Setlistenbearbeitung im Auftritt

Stand: **29.11.2026**, Songbook **0.5.3-dev3**. **+ Lieder hinzufügen** öffnet die Bibliotheksauswahl in der Setlistenansicht und unten in der Auftrittsnavigation. Dort stehen zusätzlich **Reihenfolge ändern** und **Setliste aktualisieren** bereit. Auch bestehende öffentliche Bearbeitungslinks können jetzt Lieder derselben Bibliothek ergänzen. Bedienung: [PHASE5.md](PHASE5.md), Rechte: [SHARING.md](SHARING.md).

## Lokale automatisierte Prüfungen

Nextcloud **35.0.2**, PHP **8.5.12**, SQLite und Node **24** in Docker. Upgrade auf 0.5.3-dev3 erfolgreich; keine neuen Paketabhängigkeiten oder Datenbankmigrationen.

| Prüfung | Ergebnis |
| --- | --- |
| Frontend/Vitest | **99 Tests bestanden**, 13 Dateien; davon 22 für den Auftrittsmodus |
| PHP/PHPUnit | **84 Tests bestanden**, 393 Assertions |
| HTTP: Anmeldung, Assets, CSRF | **6 Tests bestanden** |
| Bibliothek und Liededitor | **18 Tests bestanden** |
| Authentifizierte Setlisten | **8 Tests bestanden** |
| Anonyme Freigaben | **10 Tests bestanden** |
| ESLint, TypeScript, Produktionsbuild, PHP-Syntax | Erfolgreich |
| `git diff --check` | Erfolgreich |

Insgesamt **225 unterschiedliche Tests**. Die [GitHub-Pipeline](https://github.com/andrewiens/Nextcloud-songbook/actions/workflows/ci.yml) prüft denselben Testbestand bei jedem Push zusätzlich mit PHP 8.3/8.4/8.5 und einer frischen Nextcloud-Installation. Zwei lokale Freigabeläufe wurden durch die zwischenzeitliche App-Versionsaktivierung unterbrochen; nach abgeschlossenem Upgrade lief die gesamte Freigabesuite erfolgreich. Die dabei verbliebenen temporären Konten wurden gezielt bereinigt.

Geprüfte Änderungen:

- Ergänzen und Umordnen im Auftritt speichern mit der aktuellen Setlistenrevision. Die aktive Eintrags-ID und ihre Notiz bleiben erhalten; eine erfolgreiche Verschiebung lädt das unveränderte Lied nicht erneut.
- Während einer Schreibanfrage sind weitere Schreibzugriffe, Aktualisieren und Schließen gesperrt. Ein Konflikt übernimmt keine optimistische Änderung und verlangt Neuladen. Die zurückgegebene Liste synchronisiert den übergeordneten Setlisteneditor.
- Manuelles Aktualisieren erhält die aktive Position auch nach einer Umordnung. Nach deren Entfernen wird eine verbleibende Position geöffnet. Abbruchsignale schützen weiter vor verspäteten Liedantworten.
- Bearbeitungslinks laden die Liedauswahl über den neuen, tokengebundenen `choices`-Endpunkt. Eine nachträglich angelegte, noch nicht indizierte Datei lässt sich auch zu einer leeren Setliste hinzufügen. Die Originaldatei bleibt unverändert.
- Ansichtslinks erhalten HTTP 403 für die Auswahl. Dateien einer anderen Bibliothek werden weder aufgelistet noch als neue Position akzeptiert, auch nicht über manipulierte Bibliotheksparameter. Nicht lesbare, nicht teilbare und verschachtelte Dateien sind ausgeschlossen.
- Liedquelltext ist über den Link erst nach Aufnahme in die gespeicherte Setliste verfügbar. CSRF-Schutz, Widerruf, aktuelle Rechte, atomare Validierung und konkurrierende Gaständerungen bleiben geprüft.

## Browserprüfung

Eigene Testbibliothek „Livebearbeitungs-Prüfung“ mit drei selbst verfassten Liedern und „Freitagsprobe“. Keine vorhandenen Bandlieder oder Setlisten wurden verändert.

| Ansicht | Beobachtung |
| --- | --- |
| Öffentliche Bearbeitung, 1280 × 720 | **+ Lieder hinzufügen** fokussiert die Suche; Ergänzen und anschließendes Speichern erfolgreich |
| Öffentlicher Auftritt, 1280 × 720 | Bislang nicht enthaltenes Bibliothekslied hinzugefügt; Reihenfolge mit Auf-/Ab-Pfeilen gespeichert; aktuelles Lied und Notiz erhalten |
| Zweite geöffnete Leseansicht | **Setliste aktualisieren** übernimmt die geänderte Folge und zusätzliche Position; dasselbe Lied bleibt an seiner neuen Position geöffnet; keine Bearbeitungsaktionen sichtbar |
| Tablet-Viewport, 768 × 1024 | Liedsuche und feste Aktionen unten vollständig sichtbar; Liedauswahl klappt das überlagernde Menü zu und gibt das Liedblatt wieder frei |
| Schmales Display, 360 × 800 | Kein horizontaler Überlauf; Menüaktionen enden oberhalb der Fußzeile; Liedliste separat scrollbar |
| Akkordausrichtung, 360 × 800 | **52 Akkordanker, 0 px horizontale Abweichung** zur jeweiligen Textstelle |

Nachweise: [Umordnen im Auftritt](screenshots/performance-edit-desktop.jpg), [Liedauswahl auf Tablet-Größe](screenshots/performance-add-tablet.jpg).

Nextclouds öffentliche Seiten positionieren allgemeine `footer`-Elemente fest am Bildschirmrand. Die App überschreibt diese Regel innerhalb des Auftrittsmodus gezielt, damit die Fußnavigation im Layout bleibt und den Aktualisieren-Button nicht überdeckt. Die finale Browsermessung bestätigt eine angrenzende, nicht überlagernde Fußzeile.

Die synthetische Testsetliste, beide Testlinks und ihre Dateien wurden nach der Prüfung entfernt. Temporäre Integrationstestkonten wurden bereinigt; unerreichbare Bibliotheksmetadaten können im Index verbleiben.

## Grenzen und vorherige Prüfstände

Viewport-Tests ersetzen keine physischen iPad-/Android-Tests. Offline-Nutzung, Gerätefreigabe, Signierung und Store-Veröffentlichung bleiben außerhalb dieser Erweiterung. Bekannte moderate npm-Audit-Befunde und zwei fehlende Nextcloud-Core-Indizes sind im [Freigabebericht](VALIDATION_SHARING.md) dokumentiert. Separat vorbereitete lokale HTTPS-/Docker-Anpassungen sind nicht Bestandteil dieses Commits.

Vorherige Prüfstände: [Aufklappbare Navigation](VALIDATION_NAVIGATION.md), [Öffentliche Links](VALIDATION_SHARING.md), [Phase 5](VALIDATION_PHASE5.md).
