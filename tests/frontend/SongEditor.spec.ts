// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import SongEditor from '../../src/components/SongEditor.vue'
import { createSong, exportSong, openSong, saveSong, LibraryApiError } from '../../src/services/libraryApi'
import { mayLeaveEditor, protectDraft, unsavedChanges, leaveRequested, resolveLeave } from '../../src/state/editor'
import { downloadSource } from '../../src/chordpro/source'

vi.mock('../../src/services/libraryApi', async original => ({ ...await original<object>(), createSong: vi.fn(), saveSong: vi.fn(), openSong: vi.fn(), exportSong: vi.fn() }))
vi.mock('../../src/chordpro/source', async original => ({ ...await original<object>(), downloadSource: vi.fn() }))
vi.mock('@nextcloud/vue/components/NcButton', () => ({ default: { template: '<button><slot /></button>' } }))
const song = { id: 1, fileId: 11, title: 'Test', filename: 'Test.cho', artist: '', key: 'G', version: 'etag', revision: 'a'.repeat(64), canEdit: true, content: '\uFEFF{title: Test}\r\n[G]Text\r\n{future: keep}\r\n' }
let wrapper: VueWrapper
async function click(label: string): Promise<void> { await wrapper.findAll('button').find(item => item.text() === label)!.trigger('click'); await flushPromises() }
beforeEach(() => { vi.clearAllMocks(); resolveLeave(false) })
afterEach(() => { wrapper?.unmount(); vi.restoreAllMocks() })

describe('editor', () => {
  it('transposes the display without dirtying or rewriting the source', async () => {
    wrapper = mount(SongEditor, { props: { song, libraryId: 2 } })
    await click('Transponieren')
    await wrapper.get('[aria-label="Einen Halbton höher"]').trigger('click')
    expect(wrapper.findAll('.songbook-sheet-chord').map(part => part.text()).filter(Boolean)).toEqual(['G#'])
    expect(unsavedChanges.value).toBe(false)
    expect(saveSong).not.toHaveBeenCalled()
    vi.mocked(exportSong).mockResolvedValue(song)
    await click('Original exportieren')
    expect(downloadSource).toHaveBeenCalledWith(song.filename, song.content)
  })
  it('previews edits live and saves exact source with its loaded revision', async () => {
    vi.mocked(saveSong).mockResolvedValue({ ...song, content: song.content.replace('Text', 'Neu'), revision: 'b'.repeat(64) })
    wrapper = mount(SongEditor, { props: { song, libraryId: 2 } })
    await click('Quelltext bearbeiten')
    await wrapper.get('textarea').setValue('{title: Test}\n[G]Neu\n{future: keep}\n')
    expect(wrapper.get('.songbook-sheet').text()).toContain('Neu')
    expect(unsavedChanges.value).toBe(true)
    await click('Speichern')
    expect(saveSong).toHaveBeenCalledWith(1, song.content.replace('Text', 'Neu'), song.revision)
    expect(unsavedChanges.value).toBe(false)
    expect(wrapper.text()).toContain('Änderungen gespeichert')
  })
  it('keeps the draft on conflict and requires consent before replacing it', async () => {
    vi.mocked(saveSong).mockRejectedValue(new LibraryApiError(409))
    wrapper = mount(SongEditor, { props: { song, libraryId: 2 } })
    await click('Quelltext bearbeiten'); await wrapper.get('textarea').setValue('[D]Mein Entwurf')
    await click('Speichern')
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('[D]Mein Entwurf')
    await click('Aktuellen Stand laden'); expect(openSong).not.toHaveBeenCalled(); resolveLeave(false); await flushPromises()
    await click('Entwurf herunterladen'); expect(downloadSource).toHaveBeenCalledWith('Test.cho', '\uFEFF[D]Mein Entwurf')
    vi.mocked(openSong).mockResolvedValue({ ...song, content: '[A]Anderer Stand' })
    await click('Aktuellen Stand laden'); resolveLeave(true); await flushPromises()
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('[A]Anderer Stand')
    expect(unsavedChanges.value).toBe(false)
  })
  it('protects drafts on navigation and browser unload', async () => {
    wrapper = mount(SongEditor, { props: { libraryId: 2 } })
    const decision = mayLeaveEditor(); expect(leaveRequested.value).toBe(true); resolveLeave(false); expect(await decision).toBe(false)
    await click('Zur Bibliothek'); expect(wrapper.emitted('close')).toBeUndefined(); resolveLeave(false); await flushPromises()
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent
    protectDraft(event); expect(event.defaultPrevented).toBe(true)
    await click('Zur Bibliothek'); resolveLeave(true); await flushPromises(); expect(wrapper.emitted('close')).toHaveLength(1)
  })
  it('creates a named song and exports live original source separately from drafts', async () => {
    vi.mocked(createSong).mockResolvedValue(song); vi.mocked(exportSong).mockResolvedValue(song)
    wrapper = mount(SongEditor, { props: { libraryId: 2 } })
    await wrapper.get('input').setValue('Test.cho'); await wrapper.get('textarea').setValue('[G]Text')
    await click('Speichern')
    expect(createSong).toHaveBeenCalledWith(2, 'Test.cho', '[G]Text')
    await wrapper.get('textarea').setValue('[D]Entwurf')
    await click('Original exportieren')
    expect(downloadSource).toHaveBeenCalledWith('Test.cho', song.content)
  })
  it('retains source after lost access and hides editing for a reader', async () => {
    wrapper = mount(SongEditor, { props: { song: { ...song, canEdit: false }, libraryId: 2, initialEditing: true } })
    expect(wrapper.text()).not.toContain('Quelltext bearbeiten'); expect(wrapper.find('textarea').exists()).toBe(false)
    wrapper.unmount()
    wrapper = mount(SongEditor, { props: { song, libraryId: 2 } })
    await click('Quelltext bearbeiten'); await wrapper.get('textarea').setValue('Keep me')
    vi.mocked(saveSong).mockRejectedValue(new LibraryApiError(403)); await click('Speichern')
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Keep me')
    expect(unsavedChanges.value).toBe(true)
  })
})
