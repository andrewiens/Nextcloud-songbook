# Phase 4: Gemeinsame Setlisten

Songbook 0.4.0-dev4 ergänzt die gemeinsame Setlistenverwaltung. Die vorhandenen Lieddateien bleiben die einzige führende Quelle für Texte und Akkorde.

## Bedienung

1. **Setlisten** öffnen und die gewünschte Bibliothek auswählen.
2. Einen Namen eingeben und **Setliste anlegen** wählen.
3. Rechts nach Liedern suchen und sie durch Anklicken hinzufügen. Dasselbe Lied darf mehrfach vorkommen.
4. Die Liedfolge erscheint als kompakte, nummerierte Liste. **Reihenfolge bearbeiten** blendet schmale Ziehgriffe ein. Einträge mit Maus oder Touch am Griff an die gewünschte Position ziehen und loslassen. Am oberen oder unteren Rand scrollt die Liste beim Ziehen weiter. **Reihenfolge fertig** blendet die Griffe wieder aus und behält die Änderungen im Entwurf.
5. Über **⋯** neben einem Lied bei Bedarf die Notiz bearbeiten, etwa „Capo 2“ oder „direkter Übergang“, oder den Eintrag entfernen. Vorhandene Notizen stehen als Vorschau in der Liste; im geöffneten Liedblatt sind sie vollständig lesbar.
6. **Setliste speichern** übernimmt Name, Reihenfolge und Notizen zusammen.
7. Einen Titel in der Liedfolge anklicken, um das Liedblatt zu öffnen. **Vorheriges Lied** und **Nächstes Lied** wechseln zwischen Positionen; doppelte Lieder behalten ihre eigene Notiz.

**Entfernen** löscht nur den Eintrag aus dem Entwurf. **Setliste löschen** zeigt einen Bestätigungsdialog und entfernt anschließend die gemeinsame Setliste mit ihren Notizen. Die Lieddateien bleiben erhalten.

## Gemeinsame Nutzung

Alle Mitglieder mit Leserechten am verbundenen Nextcloud-Ordner sehen dieselben Setlisten. Bearbeitung, Neuerstellung und Löschen benötigen zusätzlich UPDATE am Bibliotheksordner. CREATE ist dafür nicht erforderlich. Freigaben werden weiterhin in Nextcloud Files verwaltet.

Ab 0.5.1 können einzelne Setlisten zusätzlich mit **Setliste teilen** ohne Anmeldung freigegeben werden. Berechtigungen, Ablauf, Widerruf und Tablet-Zugriff beschreibt [SHARING.md](SHARING.md).

Setlisten speichern Song-IDs, keine Kopien. Nach einer Liedänderung wird beim nächsten Öffnen oder mit **Lied neu laden** die aktuelle Datei angezeigt. Es gibt keine automatische Aktualisierung eines bereits geöffneten Liedblatts während des Spielens.

Wird eine Datei gelöscht, aus dem Bibliotheksordner verschoben oder unlesbar, bleibt ihre Position als **Lied nicht verfügbar** erhalten. Reihenfolge und Notizen gehen dadurch nicht verloren. Die Position kann entfernt werden; nach Wiederherstellung mit derselben Datei-ID hilft **Aktuellen Stand laden**. Eine neu angelegte Ersatzdatei mit neuer ID muss neu hinzugefügt werden.

## Konflikte und Entwürfe

Jeder Speicher- und Löschvorgang prüft die zuletzt gelesene Setlistenrevision. Bei gleichzeitigen Änderungen gewinnt genau ein Speicherstand. Der andere Browser erhält einen Konflikthinweis und behält seinen Entwurf. **Aktuellen Stand laden** fragt vor dem Verwerfen ungespeicherter Änderungen nach. Vorher nötige Notizen/Reihenfolge bei Bedarf selbst sichern und danach erneut einarbeiten; es gibt keine automatische Zusammenführung.

Auch Wechsel zur Bibliothek oder zu einer anderen App-Ansicht schützt der Entwurfsdialog. Beim Schließen/Neuladen der Browserseite wird der native Browserhinweis angefordert. Erzwungenes Schließen oder ein Browserabsturz kann einen ungespeicherten Entwurf verlieren; Entwürfe werden nicht dauerhaft im Browser gespeichert.

Grenzen: Namen bis 100 Zeichen, maximal 200 Positionen pro Setliste, Notizen bis 1000 Zeichen. Die Übersicht unterstützt bis zu 1000 Setlisten je Bibliothek. Große Bibliotheken behalten die bestehenden Dateilimits. Die App speichert keine Banddaten im GitHub-Repository.

## Nächste Phase

Phase 5 ergänzt einen ablenkungsarmen Auftrittsmodus mit Vollbild und einstellbarer Schriftgröße. Die vorhandene Liednavigation und die unveränderte Akkorddarstellung bilden dafür die Grundlage. Physische iPad-/Android-Tests, weitere Datenbanksysteme und Store-Freigabe bleiben gesonderte Freigabeschritte.

Technische Details: [API](API.md), [Architektur](ARCHITECTURE.md), [Prüfbericht](VALIDATION.md).
