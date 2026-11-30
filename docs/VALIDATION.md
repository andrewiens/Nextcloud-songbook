# Prüfbericht – Transposition

Stand: **30.11.2026**, Songbook **0.5.4-dev**. Der Button **Transponieren** bietet Zieltonarten, Halbton-Schritte, Vorzeichenwahl und deutsche/internationale Notation in allen Liedblättern. Bedienung und Grenzen: [TRANSPOSITION.md](TRANSPOSITION.md).

## Lokale automatisierte Prüfungen

Nextcloud **35.0.2**, PHP **8.5.12**, SQLite und Node **24** in Docker. Upgrade auf 0.5.4-dev erfolgreich. Keine neuen Paketabhängigkeiten, API-Endpunkte oder Datenbankmigrationen.

| Prüfung | Ergebnis |
| --- | --- |
| Frontend/Vitest | **126 Tests bestanden**, 15 Dateien; davon 22 Transpositionsfälle, 3 Liedblattfälle und 23 Auftrittstests |
| ESLint, TypeScript, Produktionsbuild | Erfolgreich |
| `git diff --check` | Erfolgreich |
| Originaldateien nach Browserprüfung | Beide SHA-256-Prüfsummen unverändert |

Die [GitHub-Pipeline](https://github.com/andrewiens/Nextcloud-songbook/actions/workflows/ci.yml) führt bei jedem Push zusätzlich 84 PHP-Tests auf PHP 8.3/8.4/8.5 sowie 6 HTTP-, 18 Bibliotheks-, 8 Setlisten- und 10 Freigabetests in einer frischen Nextcloud-Installation aus. Der gesamte Testbestand umfasst damit **252 unterschiedliche Tests**. PHP-/Servercode blieb bei dieser Erweiterung unverändert; die bisherigen lokalen Backend-Ergebnisse stehen im [vorherigen Prüfbericht](VALIDATION_SETLIST_EDIT.md).

Geprüfte Eigenschaften:

- Alle zwölf Tonstufen, negative Halbtonschritte, Dur/Moll, automatische und erzwungene Vorzeichen sowie B/H-Unterscheidung.
- Slash-Bass, Akkorderweiterungen, Unicode-Vorzeichen, deutsche Notennamen und benachbarte Akkorde/Taktzeichen. Unbekannte Symbole bleiben sichtbar.
- Originalbaum, Liedtext, Akkordpositionen, Wortgruppen, Capo und übrige Metadaten bleiben erhalten. Jeder Wechsel beginnt erneut beim Original.
- Die Zieltonart ändert weder den Editorentwurf noch dessen Änderungsstatus; „Original exportieren“ liefert weiterhin den Originalquelltext.
- Der Auftritt merkt sich Einstellungen je Eintrags-ID beim Vor-/Zurückwechseln und Neuladen. Es entstehen keine API-Schreibaufrufe.

## Browserprüfung

Eigene Testbibliothek „Transponier-Prüfung“ mit zwei selbst verfassten Liedern, drei Setlistenpositionen und einem öffentlichen Ansichtslink. Keine vorhandenen Bandlieder oder Setlisten wurden verändert.

| Ansicht / Aktion | Beobachtung |
| --- | --- |
| Öffentlicher Auftritt, 1280 × 720 | G → A: A, E, F#m7, Dmaj7 und E/G# korrekt angezeigt; Bedienelemente einklappbar |
| Weitere Tonarten und Notation | G → Bb mit Gm7, Ebmaj7 und F/A; deutsche Notation zeigt bei G → H unter anderem H und F#/A# |
| Originaltonart | G, D, Em7, Cmaj7 und D/F# exakt wiederhergestellt |
| Navigation und erneuter Liedabruf | Erste Position behält A; zweites Lied bleibt D; wiederholtes erstes Lied an Position 3 bleibt unabhängig in G |
| Tablet-Viewport, 768 × 1024 | Alle Auswahlfelder 48 px hoch; kein horizontaler Überlauf; **52 Akkordanker, 0 px seitliche Abweichung** zur jeweiligen Textstelle |
| Schmales Display, 360 × 800 | Steuerung bricht in Zeilen um und bleibt einklappbar; kein horizontaler Überlauf; ebenfalls **52 Akkordanker, 0 px Abweichung** |
| Browserkonsole | Keine Fehler während dieser Prüfung |

Nachweise: [Desktop](screenshots/transpose-desktop.jpg), [Tablet-Größe](screenshots/transpose-tablet.jpg).

Die synthetische Setliste, ihr Testlink und beide Dateien wurden nach erfolgreichem Prüfsummenvergleich entfernt. Unerreichbare Bibliotheksmetadaten können im Index verbleiben.

## Grenzen und vorherige Prüfstände

Die Auswahl gilt nur für die aktuelle Ansicht beziehungsweise den geöffneten Auftritt. Sie wird nicht dauerhaft gespeichert oder an andere Personen übertragen. Tabulaturen, Kommentare und nicht erkannte Akkordnotation bleiben unverändert. Viewport-Prüfungen ersetzen keine physischen iPad-/Android-Tests. Bekannte moderate npm-Audit-Befunde und zwei fehlende Nextcloud-Core-Indizes sind im [Freigabebericht](VALIDATION_SHARING.md) dokumentiert. Separat vorbereitete HTTPS-/Docker-Anpassungen sind nicht Bestandteil dieser Erweiterung.

Vorherige Prüfstände: [Setlistenbearbeitung im Auftritt](VALIDATION_SETLIST_EDIT.md), [Aufklappbare Navigation](VALIDATION_NAVIGATION.md), [Öffentliche Links](VALIDATION_SHARING.md), [Phase 5](VALIDATION_PHASE5.md).
