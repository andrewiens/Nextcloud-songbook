# Lieder transponieren

Ab **0.5.4-dev** besitzt jedes Liedblatt den Button **Transponieren**: in der Bibliothek, der Editorvorschau und in Setlisten. Im Auftrittsmodus befinden sich die Transponierung und die Schriftgröße gemeinsam im aufklappbaren Menü **Anzeige** im Header. Auch Empfänger eines öffentlichen Ansichtslinks können die Anzeige transponieren.

1. Das Liedblatt öffnen und **Transponieren** aufklappen; im Auftrittsmodus stattdessen **Anzeige** im Header wählen.
2. Wenn das Lied eine erkennbare `{key: …}`-Angabe enthält, unter **Zieltonart** eine der zwölf Tonstufen wählen. Dur oder Moll bleibt erhalten.
3. Alternativ mit **− / +** jeweils einen Halbton tiefer oder höher transponieren. Das funktioniert auch ohne Tonartangabe. „HT“ steht für Halbtonschritte; möglich sind −11 bis +11.
4. **Vorzeichen** wählt automatisch passende Kreuze/Bs oder erzwingt eine Schreibweise.
5. **Originaltonart** stellt die ursprünglichen Akkordnamen exakt wieder her.

**Notation der Datei** bestimmt die Bedeutung der ursprünglichen Akkordnamen. Standard ist **International (B / B♭)**: B entspricht dem deutschen H. In **Deutsch (H / B)** bedeutet H den natürlichen Ton und B dessen Erniedrigung. Bei deutschen Lieddateien diese Einstellung vor der Transposition wählen. H wird auch in der internationalen Einstellung als Alias für B erkannt. Die Notationswahl ist keine automatische Tonarterkennung.

## Verhalten

Grundtöne und Basstöne von Slash-Akkorden werden gemeinsam verschoben, zum Beispiel G → A, D/F# → E/G# und Cmaj7 → Dmaj7 bei +2 Halbtönen. Akkorderweiterungen wie maj7, sus4, add9 oder 7(b9) bleiben erhalten. Unterstützt werden außerdem Unicode-Vorzeichen sowie gebräuchliche Notennamen wie Cis, Es und As. Benachbarte Akkorde und Taktzeichen behalten ihre Reihenfolge.

Die Transposition betrifft die **Anzeige**. Originaldatei, Liedtext, Akkordanker, Notizen und Capo-Angabe bleiben erhalten. Speichern oder „Original exportieren“ im Liededitor schreibt beziehungsweise exportiert weiterhin den Originalquelltext samt echten Textänderungen; die gewählte Anzeigetonart wird nicht in die Datei übernommen. Es entstehen keine neuen Lieddateien oder Servereinstellungen.

Im geöffneten Auftritt bleibt die Auswahl je Setlistenposition im Arbeitsspeicher erhalten, auch beim Vor-/Zurückwechseln, erneuten Liedabruf und Umordnen. Dasselbe Lied kann als wiederholte Position eine andere Tonart erhalten. Beim Beenden des Auftritts wird diese Auswahl verworfen. Die normale Setlistenvorschau merkt sie je Entwurfsposition bis zum Neuladen/Speichern; sie wird ebenfalls nicht dauerhaft gespeichert oder an andere Personen übertragen.

## Unterstützte Grenzen

Unbekannte Akkordsymbole bleiben sichtbar und werden bei aktiver Transposition als unverändert genannt. Kommentare, unformatierte Angaben, Tabulaturen sowie relative Nashville-/römische Akkordnotation werden nicht umgerechnet. Die Anzeige weist bei unveränderten Tabulaturen/unformatierten Angaben darauf hin. Das Original wird nicht aus dem Darstellungsbaum neu erzeugt.

Grundlage für Notationssysteme und Halbtonschritte: [ChordPro-Notationen und Transposition](https://chordpro.org/chordpro/using-chordpro/). Der lokale Parser unterstützt eine bewusst begrenzte Teilmenge der [ChordPro-Akkordnotation](https://chordpro.org/chordpro/chordpro-chords/); es wird nicht die vollständige ChordPro-Referenzimplementierung eingebunden.
