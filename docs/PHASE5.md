# Phase 5: Tablet- und Auftrittsmodus

Der vereinbarte Funktionsumfang ist am **28.11.2026** abgeschlossen. Die lokale Entwicklungsfassung `0.5.0-dev3` enthält alle Funktionen dieser Phase. Die getrennte Freigabe auf physischen Zielgeräten und die Veröffentlichung gehören zur anschließenden Test-/Releasephase.

Die Erweiterung ab **0.5.2** verlegt die Liedauswahl in eine aufklappbare Navigation links. Dezente Blätterpfeile liegen unten mittig über dem Liedblatt, das Aktualisieren-Symbol bleibt unten rechts. Eine feste Fußleiste entfällt; die aktuelle Position steht im Header. Diese Bedienung gilt auch für öffentliche Setlisten-Links.

| Anforderung | Umsetzung |
| --- | --- |
| Responsives Layout | Desktop, Laptop, Tablet-Hoch-/Querformat und Smartphone; fester Header, scrollbares Liedblatt bis zum unteren Rand und schwebende Bedienelemente |
| Vollbildanzeige | Bildschirmfüllender Lesedialog und optionale Browser-Fullscreen-API mit Fehler-/Fallbackanzeige |
| Liednavigation | Vorheriges/nächstes Lied, direkte Positionswahl, Pfeiltasten und aktuelle Position |
| Schriftgröße | 16–40 px, browserbezogene Präferenz, weiterhin korrekt verankerte Akkorde |
| Touch-Bedienung | Schaltflächen mindestens 48 × 48 px, ohne erforderliche Hover-Aktionen |
| Gezielte Bearbeitung | Hintergrundeditoren inaktiv; Ergänzen und Sortieren nur über die Liednavigation mit Änderungsrecht; Start mit gespeichertem Stand |
| Online-Fehlerfälle | Aktuelle Rechteprüfung je Abruf, klarer Fehler statt veralteter Liedanzeige, erneutes Laden und Überspringen |

## Starten und bedienen

1. In Songbook die Bibliothek und **Setlisten** wählen.
2. Eine gespeicherte Setliste mit mindestens einem Lied öffnen. Falls nötig Änderungen speichern oder über „Aktuellen Stand laden“ verwerfen.
3. Optional eine bestimmte Liedposition in der Vorschau auswählen.
4. **Auftritt starten** öffnet diese Position in einer großen Leseansicht. Ohne Auswahl beginnt sie beim ersten Lied.
5. Die dezenten **Blätterpfeile unten mittig** wechseln die Position; am Computer funktionieren außerhalb der Liedliste auch die entsprechenden Tastaturpfeile. **Liedliste** oben links klappt die Navigation auf. Ein Klick auf einen Eintrag springt direkt zur gewählten Position. Das aktuelle Lied ist markiert; wiederholte Lieder behalten ihre eigene Nummer und Notiz. Auf schmalen Displays schließt die Liste nach der Auswahl automatisch. Die Anzeige „Position 2 / 8“ im Header zeigt den Fortschritt.
6. **Anzeige** im Header klappt das Menü für Schriftgröße und Transponierung auf und wieder zu. Es ist anfangs geschlossen, damit das Liedblatt mehr Platz hat, und funktioniert auch im Vollbild. **A− / A+** ändern die Schriftgröße von 16 bis 40 Pixeln. Diese Einstellung bleibt in diesem Browser gespeichert. Text und Akkorde skalieren zusammen; ihre Zuordnung bleibt erhalten. Zuklappen behält die gewählten Einstellungen bei.
7. **Vollbild** blendet zusätzlich die Browseroberfläche aus, sofern der Browser diese Funktion erlaubt. Andernfalls bleibt die große Leseansicht verfügbar.
8. **Auftritt beenden** kehrt zur Setliste zurück. Escape schließt zuerst das aufgeklappte Anzeige-Menü oder die Liedliste und anschließend die Auftrittsansicht; Browser-Vollbild kann je nach Browser einen zusätzlichen Escape-Schritt benötigen.

Bei Änderungsberechtigung steht unten in der aufgeklappten Liedliste nur **Lied hinzufügen**. **Reihenfolge ändern** befindet sich im Header der Liedliste. Die Liedsuche wählt aus der Bibliothek der Setliste. Zum Sortieren erscheint ein schmaler Ziehgriff neben jedem Lied. Mit Maus oder Touch am Griff ziehen und an der gewünschten Position loslassen; am Listenrand wird automatisch weitergescrollt. Jede Ergänzung und abgeschlossene Verschiebung wird sofort gespeichert; das angezeigte Lied und seine Notiz bleiben beim Sortieren erhalten. Abgebrochene Ziehgesten oder Loslassen außerhalb der Liste ändern nichts. **Reihenfolge fertig** beendet die Sortieransicht. Nur bei Fehlern oder Versionskonflikten erscheint im Hinweis **Aktuellen Stand laden**, damit eine möglicherweise bereits übernommene Änderung nicht doppelt ausgeführt wird.

Die dahinterliegenden Editoren sind während des Auftritts nicht bedienbar. Auch Mitglieder mit reinen Leserechten können sie verwenden. Notizen gehören zur jeweiligen Position, sodass dasselbe Lied beispielsweise am Anfang und als Zugabe unterschiedliche Hinweise anzeigen kann.

## Transponieren

Unter **Anzeige** im Header stehen die Zieltonart-Auswahl sowie Halbton-Schritte zur Verfügung. Die Wahl bleibt während des Auftritts je Position erhalten. **Originaltonart** setzt sie zurück. Die Datei bleibt unverändert; Einzelheiten zu B/H, Vorzeichen und unterstützten Akkorden: [TRANSPOSITION.md](TRANSPOSITION.md).

## Datenstand und Verbindung

Die Reihenfolge und Notizen werden beim Start erneut geladen. Um Änderungen anderer Mitglieder zu übernehmen, den Auftritt beenden und erneut starten. In der Liednavigation gibt es keinen dauerhaften Aktualisieren-Button. Nach einem Speicherfehler lädt **Aktuellen Stand laden** im Fehlerhinweis die Setliste neu und behält die aktuelle Eintrags-ID bei; wurde diese entfernt, öffnet sich die nächstgelegene verbleibende Position. Jeder Liedwechsel und die **Aktualisieren-Schaltfläche unten rechts am Liedblatt** holen dagegen die aktuelle Originaldatei. Der Scrollbereich beginnt danach wieder oben. Es gibt keine automatische Aktualisierung mitten im angezeigten Lied.

Die App benötigt eine Verbindung zur Nextcloud. Bei Ladefehlern oder fehlenden Rechten wird kein vorheriges Lied als Ersatz angezeigt. Du kannst erneut laden oder zur nächsten Position wechseln. Bereits angezeigte Inhalte werden bei einem späteren Rechteentzug nicht aus der Ferne aus dem Browser entfernt; die nächste Serveranfrage prüft die Rechte erneut.

Gespeichert wird nur die Schriftgrößenpräferenz. Es gibt keinen Offline-Modus, keine PWA-Installation und keine lokale Sicherung der Setliste. Browser-Vollbild und Schriftvergrößerung sind keine Offline-Funktionen.

## Geräte und Prüfstand

Die Ansicht passt Kopfzeile, Navigation und Liedblatt an Desktop-, Tablet- und Smartphone-Breiten an. Lange Liedzeilen brechen zwischen Wörtern um; Akkorde bleiben an ihrem Textanker. Extrem lange einzelne Wörter und Tabulaturen können innerhalb ihrer Zeile horizontal gescrollt werden.

Die durchgeführten Browsergrößen und Messergebnisse stehen in [VALIDATION.md](VALIDATION.md). Eine Prüfung in einem verkleinerten Desktop-Browser ersetzt keine Tests auf echten iPads oder Android-Tablets. Diese Geräteprüfung einschließlich dauerhaftem Browser-Vollbild und die Produktionsfreigabe stehen für Phase 6 noch aus.
