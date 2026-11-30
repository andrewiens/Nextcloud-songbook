// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import SongSheet from '../../src/components/SongSheet.vue'
vi.mock('@nextcloud/vue/components/NcButton', () => ({ default: { template: '<button><slot /></button>' } }))
let wrapper: VueWrapper
const content = '{title: Abendklang}\n{key: G}\nÜber[G]all [D/F#]Musik [Cmaj7]hier'
const chords = () => wrapper.findAll('.songbook-sheet-chord').map(part => part.text()).filter(Boolean)
const select = (name: string) => wrapper.findAll('label').find(label => label.text().startsWith(name))!.get('select')
const click = (name: string) => wrapper.findAll('button').find(button => button.text() === name || button.attributes('aria-label') === name)!.trigger('click')
afterEach(() => wrapper?.unmount())
describe('transposable song sheet', () => {
  it('selects a target key, changes accidentals, restores the exact original and preserves anchors', async () => {
    wrapper = mount(SongSheet, { props: { content, songId: 1 } })
    expect(wrapper.find('select').exists()).toBe(false)
    const anchors = wrapper.findAll('.songbook-sheet-part').map(part => [part.attributes('data-offset'), part.get('.songbook-sheet-lyric').text()])
    await click('Transponieren'); await select('Zieltonart').setValue('9')
    expect(chords()).toEqual(['A', 'E/G#', 'Dmaj7'])
    expect(wrapper.get('.songbook-sheet-details').text()).toContain('Tonart: A')
    await select('Vorzeichen').setValue('flat')
    expect(chords()).toEqual(['A', 'E/Ab', 'Dmaj7'])
    expect(wrapper.findAll('.songbook-sheet-part').map(part => [part.attributes('data-offset'), part.get('.songbook-sheet-lyric').text()])).toEqual(anchors)
    expect(wrapper.props()).toMatchObject({ content })
    await click('Originaltonart'); expect(chords()).toEqual(['G', 'D/F#', 'Cmaj7'])
  })
  it('offers semitone steps without key metadata and keeps unrecognized labels visible', async () => {
    wrapper = mount(SongSheet, { props: { content: '[Bb]Text [N.C.] [Unknown]' } })
    await click('Transponieren')
    expect(wrapper.text()).toContain('Keine Tonart angegeben')
    await click('Einen Halbton tiefer')
    expect(chords()).toEqual(['A', 'N.C.', 'Unknown'])
    expect(wrapper.get('[role="status"]').text()).toContain('Unknown')
  })
  it('does not carry an uncontrolled transposition into a different song', async () => {
    wrapper = mount(SongSheet, { props: { content, songId: 1 } })
    await click('Transponieren'); await click('Einen Halbton höher')
    await wrapper.setProps({ songId: 2, content: '{key: C}\n[C]Neu' })
    expect(chords()).toEqual(['C'])
  })
})
