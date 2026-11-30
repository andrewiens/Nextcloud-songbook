// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { parseChordPro } from '../../src/chordpro/parse'
import { originalTransposition, parseKey, transposeChord, transposeSheet } from '../../src/chordpro/transpose'

describe('chord transposition', () => {
  it.each([
    ['C', 2, 'sharp', 'D'], ['Am7', 2, 'sharp', 'Bm7'], ['D/F#', 2, 'sharp', 'E/G#'],
    ['Cmaj7/E', -2, 'flat', 'Bbmaj7/D'], ['Bb7', 1, 'sharp', 'B7'], ['F♯m7/C♯', 1, 'flat', 'Gm7/D'],
    ['C7(b9)', 2, 'sharp', 'D7(b9)'], ['C6/9', 2, 'sharp', 'D6/9'], ['(G/B)', 1, 'flat', '(Ab/C)'],
    ['Esus4', 2, 'sharp', 'F#sus4'], ['Asus2', 2, 'sharp', 'Bsus2'], ['Cdim7', -1, 'flat', 'Bdim7'],
    ['Cø7', 2, 'sharp', 'Dø7'], ['C#maj7#11', 2, 'sharp', 'D#maj7#11'],
    ['B#', 1, 'flat', 'Db'], ['Cbb', 1, 'sharp', 'B'], ['Gis', 2, 'flat', 'Bb'],
  ] as const)('transposes %s by %i semitones with %s spelling', (source, steps, style, expected) => {
    expect(transposeChord(source, steps, style)).toBe(expected)
  })
  it('distinguishes German B/H from international B and transposes bass notes', () => {
    expect(transposeChord('B/H', 2, 'sharp', 'german')).toBe('C/C#')
    expect(transposeChord('B', 2, 'sharp', 'international')).toBe('C#')
    expect(transposeChord('A', 2, 'sharp', 'german')).toBe('H')
    expect(transposeChord('A', 1, 'flat', 'german')).toBe('B')
    expect(transposeChord('Es', 2, 'flat', 'german')).toBe('F')
    expect(transposeChord('Asus4', 2, 'sharp', 'german')).toBe('Hsus4')
  })
  it('supports every chromatic target and reverse shifts without accumulated changes', () => {
    const expected = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
    for (const [steps, name] of expected.entries()) {
      expect(transposeChord('C', steps, 'flat')).toBe(name)
      expect(transposeChord(name, -steps, 'sharp')).toBe('C')
    }
  })
  it('preserves unknown labels instead of treating arbitrary words as chords', () => {
    for (const label of ['Chorus', 'Bridge', 'Amateur', 'Halleluja', 'C/G/B', 'C<script>', 'Ccustom', 'N.C.', 'IV', '1']) {
      expect(transposeChord(label, 2, 'sharp')).toBeUndefined()
    }
  })
  it('keeps major and minor keys and chooses flats appropriate to the target key', () => {
    expect(parseKey('C minor')).toEqual({ pitch: 0, minor: true })
    expect(parseKey('F# major')).toEqual({ pitch: 6, minor: false })
    expect(parseKey('Bb')).toEqual({ pitch: 10, minor: false })
    expect(parseKey('B', 'german')).toEqual({ pitch: 10, minor: false })
    expect(parseKey('Cmaj7')).toBeUndefined()
    const result = transposeSheet(parseChordPro('{key: Em}\n[Em]Text [B7]Ende'), { ...originalTransposition(), semitones: 1 })
    expect(result.sheet.metadata.key).toEqual(['Fm'])
    expect(result.sheet.lines.flatMap(line => line.words.flatMap(word => word.parts)).filter(part => part.chord).map(part => part.chord)).toEqual(['Fm', 'C7'])
  })
  it('preserves lyric anchors, grouping, metadata and original source while moving chords', () => {
    const content = '\uFEFF{title: Test}\r\n{key: G}\r\n{capo: 2}\r\n  Über[G]all   [D/F#]klingt Mu[Cmaj7]sik  \r\n[||:][G][D]  [N.C.]\r\n{sot}\r\nE|--[5]--\r\n{eot}\r\n[Unknown]Text'
    const original = parseChordPro(content)
    const saved = JSON.stringify(original)
    const result = transposeSheet(original, { ...originalTransposition(), semitones: 2 })
    expect(JSON.stringify(original)).toBe(saved)
    expect(result.sheet.metadata).toMatchObject({ key: ['A'], capo: ['2'], title: ['Test'] })
    const parts = result.sheet.lines.flatMap(line => line.words.flatMap(word => word.parts))
    expect(parts.filter(part => part.chord).map(part => part.chord)).toEqual(['A', 'E/G#', 'Dmaj7', '||: A E', 'N.C.', 'Unknown'])
    const anchors = (sheet: typeof original) => sheet.lines.map(line => ({ ...line, words: line.words.map(word => ({ parts: word.parts.map(({ text, offset }) => ({ text, offset })) })) }))
    expect(anchors(result.sheet)).toEqual(anchors(original))
    expect(result.unknown).toEqual(['Unknown']); expect(result.hasLiteral).toBe(true)
    expect(transposeSheet(original, originalTransposition()).sheet).toBe(original)
  })
})
