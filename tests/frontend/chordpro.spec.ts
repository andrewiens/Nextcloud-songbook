// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { parseChordPro } from '../../src/chordpro/parse'
import { editorText, sourceText } from '../../src/chordpro/source'
import SongSheet from '../../src/components/SongSheet.vue'
vi.mock('@nextcloud/vue/components/NcButton', () => ({ default: { template: '<button><slot /></button>' } }))

describe('ChordPro display and lossless source', () => {
  it('anchors chords to precise lyric offsets, including inside Unicode words', () => {
    const sheet = parseChordPro('  Über[G]all   [D/F#]klingt Mu[Cmaj7]sik  ')
    const line = sheet.lines[0]!
    expect(line.text).toBe('  Überall   klingt Musik  ')
    const parts = line.words.flatMap(word => word.parts)
    expect(parts.map(part => part.text).join('')).toBe(line.text)
    expect(parts.filter(part => part.chord).map(({ chord, offset, text }) => ({ chord, offset, text }))).toEqual([
      { chord: 'G', offset: 6, text: 'all' }, { chord: 'D/F#', offset: 12, text: 'klingt' }, { chord: 'Cmaj7', offset: 21, text: 'sik' },
    ])
    expect(line.words.find(word => word.parts.some(part => part.text === 'Über'))?.parts.map(part => part.text).join('')).toBe('Überall')
  })
  it('preserves leading space anchors, repeated spaces and chords at line ends', () => {
    const line = parseChordPro('[G]  Ein [Am]Test [D]').lines[0]!
    expect(line.text).toBe('  Ein Test ')
    expect(line.words.flatMap(word => word.parts).filter(part => part.chord).map(part => [part.offset, part.text])).toEqual([[0, '  '], [6, 'Test'], [11, '']])
  })
  it('renders adjacent rhythm signs and instrumental chords without losing labels', () => {
    const line = parseChordPro('[||:][Bb]    [|][Fsus]  [.] [:||]').lines[0]!
    expect(line.kind).toBe('instrumental')
    expect(line.words.flatMap(word => word.parts).map(part => part.chord)).toEqual(['||: Bb', '| Fsus', '.', ':||'])
  })
  it('supports metadata, short section directives, comments and literal tablature', () => {
    const sheet = parseChordPro('\uFEFF{t: Übung}\r\n{artist: Band}\r\n{key: Bb}\r\n{tempo: 72}\r\n{time: 6/8}\r\n{ccli: 123}\r\n{soc}\r\n[C]Text\r\n{eoc}\r\n{c: Solo}\r\n{sot}\r\nE|--[5]--\r\n{eot}\r\n')
    expect(sheet.title).toBe('Übung')
    expect(sheet.metadata).toMatchObject({ artist: ['Band'], time: ['6/8'], ccli: ['123'] })
    expect(sheet.lines.find(line => line.kind === 'lyrics')?.chorus).toBe(true)
    expect(sheet.lines.find(line => line.kind === 'literal')?.text).toBe('E|--[5]--')
    expect(sheet.diagnostics).toEqual([])
  })
  it('reports malformed brackets and sections while retaining unsupported text', () => {
    const sheet = parseChordPro('{future: keep}\n{x_custom: preserve}\n{soc}\n[Am missing\n{eov}\n{title: broken')
    expect(sheet.lines[0]?.text).toBe('{future: keep}')
    expect(sheet.diagnostics.map(item => item.line)).toEqual([1, 4, 5, 6, 3])
  })
  it('never interprets source or metadata as HTML', () => {
    const wrapper = mount(SongSheet, { props: { content: '{title: <img src=x onerror=alert(1)>}\n[<script>x</script>]<svg onload=alert(2)>' } })
    expect(wrapper.find('img, script, svg').exists()).toBe(false)
    expect(wrapper.text()).toContain('<script>x</script>')
    wrapper.unmount()
  })
  it('round-trips untouched original bytes and keeps BOM/CRLF when edited', () => {
    const source = '\uFEFF{unknown: keep}\r\n[G]Ä  ö\r\n'
    expect(sourceText(source, editorText(source))).toBe(source)
    expect(sourceText(source, editorText(source).replace('Ä', 'Ü'))).toBe(source.replace('Ä', 'Ü'))
    const mixed = '{t: Test}\r\n\n[C]Text\r'
    expect(sourceText(mixed, editorText(mixed))).toBe(mixed)
  })
})
