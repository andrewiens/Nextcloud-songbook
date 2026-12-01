# Phase 3: ChordPro-Editor und Liedblatt

Die Lieder-Seite zeigt eine kompakte, nummerierte Liste. Ein einfacher Klick zeigt das Liedblatt rechts neben der Liste; bei schmalen Ansichten steht die Vorschau darunter. Ein Doppelklick öffnet bei Änderungsrecht direkt den Editor: am Desktop links der Quelltext, rechts die Live-Vorschau; bei schmaleren Ansichten untereinander. **Quelltext bearbeiten** in der Vorschau bietet denselben Einstieg für Touch- und Tastaturbedienung. Die bestehende Ordnerstruktur bleibt erhalten. Die App verarbeitet weiterhin die direkt im ausgewählten Bibliotheksordner liegenden Dateien.

## Benutzung

1. Ein Lied doppelt anklicken oder in der Vorschau **Quelltext bearbeiten** wählen. Zum Anlegen **Neues Lied** verwenden und einen Dateinamen mit `.cho`, `.pro` oder `.chordpro` eingeben. **Zur Bibliothek** führt vom Editor zurück zur Liste und Vorschau.
2. Akkorde direkt vor die zugehörige Textstelle setzen: `Mu[C]sik` zeigt C über „sik“. `[G]Text` zeigt G über dem ersten Buchstaben. Ein Leerzeichen nach dem Akkord gehört zum Text und bleibt als Ankerposition erhalten.
3. Die Vorschau aktualisiert sich beim Schreiben. Hinweise nennen die Zeile mit einer unvollständigen Klammer, einer unbekannten Direktive oder einem unpassenden Abschnittsende. Hinweise blockieren das Speichern nicht; der Quelltext bleibt erhalten.
4. **Speichern** schreibt die ChordPro-Datei in Nextcloud. Lesefreigaben können Lieder ansehen und exportieren, aber nicht bearbeiten. Das Anlegen neuer Dateien benötigt zusätzlich Anlegerechte im Ordner.
5. **Original exportieren** lädt den aktuellen Serverstand als ChordPro-Datei. **Entwurf herunterladen** sichert den noch nicht gespeicherten Editorinhalt. Der Export ist kein PDF-Export.

Bei Navigation, Bibliothekswechsel oder Beenden der Bearbeitung zeigt ein Nextcloud-Dialog ungespeicherte Änderungen an. **Weiter bearbeiten** erhält den Entwurf. **Änderungen verwerfen** führt die angeforderte Aktion aus. Beim Schließen/Neuladen der Browserseite wird zusätzlich der Browser-Entwurfsschutz angefordert; mobile Browser und ein erzwungenes Beenden können solche Warnungen unterdrücken. Es gibt noch keine dauerhafte lokale Entwurfssicherung.

## Akkorde und Zeilenumbrüche

Jeder Akkord ist mit dem direkt folgenden Textabschnitt verbunden. Beide stehen linksbündig in derselben CSS-Rasterspalte. Der Renderer rechnet nicht mit einer geschätzten Anzahl von Leerzeichen. Das funktioniert mit proportionaler Schrift, Umlauten, Slash-Akkorden und Akkorden mitten im Wort.

Wortteile werden beim Umbruch zusammengehalten. Längere Akkordbezeichnungen können einen Abschnitt verbreitern, damit sie nicht mit dem nächsten Akkord überlappen. Dadurch kann zusätzlicher Abstand entstehen; die Zuordnung zur Textstelle bleibt bestehen. Einzelne Wörter oder Tabulaturzeilen, die selbst breiter als die Ansicht sind, bleiben horizontal scrollbar. Reine Instrumentalzeilen bewahren Rhythmuszeichen und Quelltext-Leerzeichen in ihrer Reihenfolge.

## Unterstützte Teilmenge

Grundlage ist die [offizielle ChordPro-Direktivenspezifikation](https://www.chordpro.org/chordpro/chordpro-directives/). Phase 3 unterstützt:

- Titel (`title`, `t`), Untertitel (`subtitle`, `st`), Interpret, Tonart, Capo, Takt und Tempo.
- Metadaten für Komponist, Textautor, Album und Jahr werden erkannt; Copyright, Fußzeile, CCLI-Nummer und CCLI-Lizenz werden im Liedblatt-Fußbereich angezeigt. `footer`, `ccli` und `ccli_license` sind ergänzte Eingabeformen für vorhandene Dateien.
- Akkordklammern im Text, auch `Bb/D`, `F(4)`, `N.C.` und reine Instrumentalzeilen. Rhythmuszeichen wie `|`, `||:`, `:||` und `.` werden als Beschriftungen bewahrt, nicht harmonisch interpretiert.
- Strophe, Refrain, Bridge und Tabulatur mit `start_of_…`/`end_of_…` sowie `sov/eov`, `soc/eoc`, `sob/eob`, `sot/eot`. Abschnittsbezeichnungen einschließlich `label="…"` werden unterstützt.
- Kommentare (`comment`, `c`, `ci`, `cb`, `comment_italic`, `comment_box`, `highlight`) als Abschnittsüberschriften, Leerzeilen und `new_page`/`np` als Abstand. Quelltext-Kommentarzeilen mit `#` erscheinen nicht im Liedblatt.

Unbekannte Direktiven bleiben im Quelltext und erscheinen mit Hinweis als sicherer Klartext. Unbekannte `x_`-Erweiterungen bleiben ohne Warnung allein im Quelltext, wie in der Spezifikation vorgesehen. HTML wird als Text behandelt; es gibt kein `v-html`. Nicht implementiert sind unter anderem automatische Refrainwiederholung, Akkorddiagramme, Transponierung, bedingte Direktiven, Musiknotation sowie Druck-/PDF-Seitenlayout.

## Original und Konflikte

Der Parser erzeugt nur die Anzeige. Gespeichert wird der bearbeitete Quelltext; er wird nicht aus dem Parserbaum rekonstruiert. Import und Originalexport bewahren alle UTF-8-Bytes einschließlich BOM und Zeilenenden. Ein unveränderter Entwurf bleibt bytegleich. Bei Bearbeitung bleiben BOM und die erste erkannte Zeilenende-Art erhalten. Eine Datei mit gemischten CR/LF/CRLF-Zeilenenden wird erst nach einer tatsächlichen Textänderung auf diese Art vereinheitlicht.

Beim Öffnen liefert die API eine Inhaltsrevision. Beim Speichern vergleicht der Server diese mit der aktuellen Datei unter einer exklusiven Nextcloud-Dateisperre. Bei einer abweichenden Revision, ersetzten Datei oder belegten Sperre wird HTTP 409 zurückgegeben. Der Browser erhält den Entwurf und bietet **Aktuellen Stand laden** sowie den Entwurfsdownload. Ein erzwungenes Überschreiben ohne Abgleich wird nicht angeboten. Nach einem Netzwerkfehler kann ein Speichervorgang bereits abgeschlossen sein; deshalb vor erneutem Bearbeiten den aktuellen Stand prüfen.

Speichern verwendet die öffentliche `File::fopen('r+')`-Schnittstelle ohne vorheriges Kürzen. Native Vorab-Schreibhooks werden durchlaufen, danach aktualisiert die öffentliche Updater-API den Dateicache. Bei einem Schreibfehler versucht Songbook, die vorherigen Bytes unter derselben Sperre wiederherzustellen. Das ist keine ausfallsichere Dateisystemtransaktion: dauerhafter Speicherfehler, Prozessabbruch oder Systemausfall können eine Wiederherstellung verhindern.

Die geprüfte Kombination ist Nextcloud 35.0.2 mit lokalem Speicher und Benutzerfreigaben. Zum Schreiben sind aktive Nextcloud-Dateisperrung und ein les-/schreibbarer, positionierbarer und kürzbarer Stream erforderlich. Ungeeignete Speicher werden ohne ungeschützten Ersatzweg abgewiesen. Verschlüsselung, externe Speicher, Gruppenordner-ACLs und zusätzliche Storage-Wrapper brauchen vor Produktiveinsatz eigene Tests. Details: [Architektur](ARCHITECTURE.md), [API](API.md), [Prüfbericht](VALIDATION.md).

## Lokales Upgrade

Im Verzeichnis `songbook`, mit vorhandener `.env`:

```sh
docker compose run --rm node run build
docker compose exec -T --user www-data nextcloud php occ upgrade
docker compose restart nextcloud
```

Danach Songbook neu laden. Bei Entwicklung mit derselben Versionsnummer den Browsercache beim Neuladen umgehen. Phase 3 benötigt keine zusätzliche Datenbankmigration und legt keine Lieddateien automatisch an.

![Editor mit selbst erstelltem Testbeispiel](screenshots/phase3-editor-desktop.jpg)

Der Screenshot enthält ausschließlich synthetischen Testtext. Private Lieddateien gehören nicht in das Repository.
