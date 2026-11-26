// SPDX-License-Identifier: AGPL-3.0-or-later
export interface Part { chord: string; text: string; offset: number }
export interface Word { parts: Part[] }
export interface Line { number: number; kind: 'lyrics' | 'instrumental' | 'blank' | 'comment' | 'section' | 'literal'; text: string; words: Word[]; chorus: boolean }
export interface Diagnostic { line: number; message: string }
export interface Sheet { title: string; metadata: Record<string, string[]>; lines: Line[]; diagnostics: Diagnostic[] }

const aliases: Record<string, string> = { t: 'title', st: 'subtitle', c: 'comment', ci: 'comment', cb: 'comment', comment_italic: 'comment', comment_box: 'comment', soc: 'start_of_chorus', eoc: 'end_of_chorus', sov: 'start_of_verse', eov: 'end_of_verse', sob: 'start_of_bridge', eob: 'end_of_bridge', sot: 'start_of_tab', eot: 'end_of_tab' }
const metadata = new Set(['title', 'subtitle', 'artist', 'composer', 'lyricist', 'key', 'time', 'tempo', 'capo', 'copyright', 'footer', 'ccli', 'ccli_license', 'album', 'year'])
const sectionNames: Record<string, string> = { chorus: 'Refrain', verse: 'Strophe', bridge: 'Bridge', tab: 'Instrumental' }

/** Offsets refer to the original lyric text after removing chord brackets only. */
export function tokenize(line: string, number: number, diagnostics: Diagnostic[]): { words: Word[]; lyric: string; instrumental: boolean } {
  const parts: Part[] = []
  let text = '', chord = '', offset = 0, anchor = 0
  const flush = () => { if (text || chord) parts.push({ chord, text, offset: anchor }); text = ''; chord = ''; anchor = offset }
  for (let i = 0; i < line.length; i++) {
    const char = line[i]!
    if (char === '[') {
      const end = line.indexOf(']', i + 1)
      if (end < 0 || line.slice(i + 1, end).includes('[')) {
        diagnostics.push({ line: number, message: 'Akkordklammer ist nicht geschlossen.' })
        text += char; offset++; continue
      }
      const label = line.slice(i + 1, end)
      if (!label) diagnostics.push({ line: number, message: 'Leere Akkordklammer.' })
      if (text) flush()
      chord += (chord ? ' ' : '') + label
      i = end
    } else { text += char; offset++ }
  }
  flush()
  const lyric = parts.map(part => part.text).join('')
  const instrumental = lyric.trim() === '' && parts.some(part => part.chord)
  if (instrumental) return { lyric, instrumental, words: parts.map(part => ({ parts: [part] })) }
  // Keep fragments of the same word together, even when a chord is inside it.
  // Whitespace remains actual text, never a guessed number of padding spaces.
  const words: Word[] = []
  let current: Word = { parts: [] }
  for (const part of parts) {
    const chunks = part.text.match(/\s+|\S+/gu) ?? ['']
    let used = 0
    for (const [index, chunk] of chunks.entries()) {
      const item = { chord: index === 0 ? part.chord : '', text: chunk, offset: part.offset + used }
      used += chunk.length
      if (/^\s+$/u.test(chunk)) {
        if (current.parts.length) { words.push(current); current = { parts: [] } }
        words.push({ parts: [item] })
      } else current.parts.push(item)
    }
  }
  if (current.parts.length) words.push(current)
  return { words, lyric, instrumental }
}

/** Parse a display copy. Never regenerate the stored ChordPro source from this tree. */
export function parseChordPro(source: string, fallback = 'Neues Lied'): Sheet {
  const sheet: Sheet = { title: fallback, metadata: {}, lines: [], diagnostics: [] }
  const sections: { name: string; line: number }[] = []
  for (const [index, raw] of source.replace(/^\uFEFF/u, '').split(/\r\n|\r|\n/u).entries()) {
    const number = index + 1
    const chorus = sections.some(section => section.name === 'chorus')
    const add = (kind: Line['kind'], text: string, words: Word[] = []) => sheet.lines.push({ number, kind, text, words, chorus })
    if (/^\s*#/u.test(raw)) continue
    const directive = raw.match(/^\s*\{\s*([\w-]+)(?:\s*:\s*|\s+)?(.*?)\}\s*$/u)
    if (directive) {
      const name = aliases[directive[1]!.toLowerCase()] ?? directive[1]!.toLowerCase()
      const value = directive[2]!.trim()
      if (metadata.has(name)) {
        ;(sheet.metadata[name] ??= []).push(value)
        if (name === 'title' && value && sheet.title === fallback) sheet.title = value
      } else if (name === 'comment' || name === 'highlight') add('comment', value)
      else if (name.startsWith('start_of_') && sectionNames[name.slice(9)]) {
        const section = name.slice(9)
        sections.push({ name: section, line: number })
        const label = value.match(/^label\s*=\s*["'](.*)["']$/u)?.[1] ?? value
        add('section', label || sectionNames[section]!)
      } else if (name.startsWith('end_of_') && sectionNames[name.slice(7)]) {
        if (sections.at(-1)?.name === name.slice(7)) sections.pop()
        else sheet.diagnostics.push({ line: number, message: 'Abschnittsende passt nicht zum geöffneten Abschnitt.' })
      } else if (name === 'new_page' || name === 'np') add('blank', '')
      else if (!name.startsWith('x_')) {
        sheet.diagnostics.push({ line: number, message: `Direktive „${name}“ wird unverändert bewahrt, aber nicht formatiert.` })
        add('literal', raw)
      }
      continue
    }
    if (raw.trim().startsWith('{')) sheet.diagnostics.push({ line: number, message: 'Unvollständige oder ungültige Direktive.' })
    if (sections.at(-1)?.name === 'tab') { add('literal', raw); continue }
    if (raw === '') { add('blank', ''); continue }
    const tokens = tokenize(raw, number, sheet.diagnostics)
    add(tokens.instrumental ? 'instrumental' : 'lyrics', tokens.lyric, tokens.words)
  }
  for (const section of sections) sheet.diagnostics.push({ line: section.line, message: `Abschnitt „${section.name}“ ist nicht geschlossen.` })
  return sheet
}
