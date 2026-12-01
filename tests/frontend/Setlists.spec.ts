// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import Setlists from '../../src/components/Setlists.vue'
import { createSetlist, deleteSetlist, listSetlists, openSetlist, saveSetlist, type Setlist } from '../../src/services/setlistApi'
import { LibraryApiError, listSongs, openSong } from '../../src/services/libraryApi'
import { leaveRequested, resolveLeave, unsavedChanges } from '../../src/state/editor'
import { listSharedSongs, openSharedSetlist, openSharedSong, saveSharedSetlist } from '../../src/services/shareApi'
import { dragSetlist } from './dragSetlist'

vi.mock('../../src/services/setlistApi', () => ({ createSetlist: vi.fn(), deleteSetlist: vi.fn(), listSetlists: vi.fn(), openSetlist: vi.fn(), saveSetlist: vi.fn() }))
vi.mock('../../src/services/libraryApi', async original => ({ ...await original<object>(), listSongs: vi.fn(), openSong: vi.fn() }))
vi.mock('../../src/services/shareApi', () => ({ listSharedSongs: vi.fn(), openSharedSetlist: vi.fn(), openSharedSong: vi.fn(), saveSharedSetlist: vi.fn() }))
vi.mock('../../src/components/PerformanceView.vue', () => ({ default: { template: '<div data-performance>Auftrittsansicht</div>' } }))
vi.mock('@nextcloud/vue/components/NcButton', () => ({ default: { template: '<button><slot /></button>' } }))
vi.mock('@nextcloud/vue/components/NcDialog', () => ({ default: { template: '<div role="dialog"><slot /><slot name="actions" /></div>' } }))
const song = { id: 7, fileId: 70, title: 'Abendklang', filename: 'test.cho', artist: 'Testband', key: 'G', version: 'v1' }
const setlist: Setlist = { id: 1, libraryId: 2, name: 'Freitag', revision: 3, createdAt: 1, updatedAt: 2, canEdit: true, items: [
  { id: 10, songId: 7, notes: 'Intro', position: 0, song }, { id: 11, songId: 7, notes: 'Zugabe', position: 1, song },
] }
let wrapper: VueWrapper
async function click(label: string): Promise<void> { await wrapper.findAll('button').find(item => item.text() === label)!.trigger('click'); await flushPromises() }
async function open(): Promise<void> {
  wrapper = mount(Setlists, { props: { library: { id: 2, folderId: 20, name: 'Band', canImport: true } } })
  await flushPromises(); await wrapper.get('.songbook-song').trigger('click'); await flushPromises()
}
beforeEach(() => {
  vi.clearAllMocks(); resolveLeave(false); unsavedChanges.value = false
  vi.mocked(listSetlists).mockResolvedValue({ setlists: [setlist], canEdit: true })
  vi.mocked(openSetlist).mockResolvedValue(setlist)
  vi.mocked(listSongs).mockResolvedValue({ songs: [song], warnings: [] })
  vi.mocked(listSharedSongs).mockResolvedValue({ songs: [song, { ...song, id: 8, title: 'Neues Lied' }], warnings: [] })
  vi.mocked(openSong).mockResolvedValue({ ...song, content: '{title: Abendklang}\n[G]Test', revision: 'a'.repeat(64), canEdit: true })
})
afterEach(() => { wrapper?.unmount(); resolveLeave(false) })

describe('shared setlists', () => {
  it('opens guest read links without private APIs or management controls', async () => {
    vi.mocked(openSharedSetlist).mockResolvedValue({ ...setlist, canEdit: false, canShare: false })
    vi.mocked(openSharedSong).mockResolvedValue({ ...song, content: '[G]Gast', revision: 'a'.repeat(64), canEdit: false })
    wrapper = mount(Setlists, { props: { publicToken: 'a'.repeat(64) } }); await flushPromises()
    expect(listSetlists).not.toHaveBeenCalled(); expect(listSongs).not.toHaveBeenCalled(); expect(listSharedSongs).not.toHaveBeenCalled()
    for (const label of ['Setliste teilen', 'Setliste löschen', 'Alle Setlisten', 'Setliste speichern', 'Reihenfolge bearbeiten']) expect(wrapper.text()).not.toContain(label)
    await wrapper.get('.songbook-setlist-title').trigger('click'); await flushPromises()
    expect(openSharedSong).toHaveBeenCalledWith('a'.repeat(64), 7, expect.any(AbortSignal))
    expect(openSong).not.toHaveBeenCalled()
  })
  it('adds a new library song through a guest edit link without private API calls', async () => {
    vi.mocked(openSharedSetlist).mockResolvedValue({ ...setlist, canShare: false })
    vi.mocked(saveSharedSetlist).mockResolvedValue({ ...setlist, revision: 4 })
    wrapper = mount(Setlists, { props: { publicToken: 'a'.repeat(64) } }); await flushPromises()
    expect(listSongs).not.toHaveBeenCalled()
    expect(listSharedSongs).toHaveBeenCalledWith('a'.repeat(64), expect.any(AbortSignal))
    await wrapper.get('[aria-label="Neues Lied hinzufügen"]').trigger('click')
    await wrapper.get('#setlist-name').setValue('Gast'); await click('Setliste speichern')
    expect(saveSharedSetlist).toHaveBeenCalledWith('a'.repeat(64), 3, 'Gast', [{ id: 10, songId: 7, notes: 'Intro' }, { id: 11, songId: 7, notes: 'Zugabe' }, { songId: 8, notes: '' }])
    expect(saveSetlist).not.toHaveBeenCalled()
    expect(unsavedChanges.value).toBe(false)
  })
  it('starts the performance view for readers and requires saved drafts', async () => {
    vi.mocked(openSetlist).mockResolvedValue({ ...setlist, canEdit: false })
    await open(); await click('Auftritt starten')
    expect(wrapper.find('[data-performance]').exists()).toBe(true)
    wrapper.unmount()
    vi.mocked(openSetlist).mockResolvedValue(setlist)
    await open(); await wrapper.get('#setlist-name').setValue('Unsaved')
    const start = wrapper.findAll('button').find(button => button.text() === 'Auftritt starten')!
    expect(start.attributes('disabled')).toBeDefined()
    await start.trigger('click'); expect(wrapper.find('[data-performance]').exists()).toBe(false)
  })

  it('adds duplicate songs, reorders stable occurrences, removes and saves all changes together', async () => {
    await open()
    expect(wrapper.find('.songbook-drag').exists()).toBe(false)
    expect(wrapper.find('textarea').exists()).toBe(false)
    await wrapper.get('[aria-label="Abendklang hinzufügen"]').trigger('click')
    await click('Reihenfolge bearbeiten')
    expect(wrapper.get('[aria-controls="setlist-items"]').attributes('aria-pressed')).toBe('true')
    await dragSetlist(wrapper.element, 3, 2)
    await click('Reihenfolge fertig')
    expect(wrapper.find('.songbook-drag').exists()).toBe(false)
    expect(wrapper.find('.songbook-setlist-actions').exists()).toBe(false)
    expect(unsavedChanges.value).toBe(true)
    expect(saveSetlist).not.toHaveBeenCalled()
    await wrapper.get('[aria-label="Position 2 bearbeiten"]').trigger('click')
    await wrapper.get('textarea').setValue('Capo 2')
    await wrapper.get('[aria-label="Position 1 bearbeiten"]').trigger('click')
    await wrapper.get('[aria-label="Position 1 entfernen"]').trigger('click')
    await wrapper.get('#setlist-name').setValue('Auftritt')
    vi.mocked(saveSetlist).mockResolvedValue({ ...setlist, revision: 4 })
    await click('Setliste speichern')
    expect(saveSetlist).toHaveBeenCalledWith(1, 3, 'Auftritt', [{ songId: 7, notes: 'Capo 2' }, { id: 11, songId: 7, notes: 'Zugabe' }])
    expect(unsavedChanges.value).toBe(false)
  })
  it('sorts with captured pointer movement and cancels outside drops', async () => {
    await open(); await click('Reihenfolge bearbeiten')
    const handle = wrapper.get('[aria-label="Position 1 ziehen"]')
    Object.assign(handle.element, { setPointerCapture: vi.fn(), hasPointerCapture: () => true, releasePointerCapture: vi.fn() })
    const pointer = async (type: string, init: PointerEventInit) => { handle.element.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, ...init })); await flushPromises() }
    const hit = vi.fn().mockReturnValue(wrapper.findAll('.songbook-setlist-item')[1]!.element)
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: hit })
    try {
      await pointer('pointerdown', { button: 0, pointerId: 1, clientX: 10, clientY: 10 })
      await pointer('pointermove', { pointerId: 1, clientX: 10, clientY: 90 })
      await pointer('pointerup', { pointerId: 1, clientX: 10, clientY: 90 })
      expect(wrapper.findAll('.songbook-setlist-item')[0]!.get('.songbook-setlist-note-preview').text()).toBe('Zugabe')
      expect(unsavedChanges.value).toBe(true)
      hit.mockReturnValue(null)
      await pointer('pointerdown', { button: 0, pointerId: 2, clientX: 10, clientY: 10 })
      await pointer('pointerup', { pointerId: 2, clientX: 10, clientY: 90 })
      expect(wrapper.findAll('.songbook-setlist-item')[0]!.get('.songbook-setlist-note-preview').text()).toBe('Zugabe')
    } finally { Reflect.deleteProperty(document, 'elementFromPoint') }
  })
  it('keeps the draft on conflict and guards list navigation', async () => {
    await open(); await wrapper.get('#setlist-name').setValue('Mein Entwurf')
    vi.mocked(saveSetlist).mockRejectedValue(new LibraryApiError(409))
    await click('Setliste speichern')
    expect(wrapper.get('[role="alert"]').text()).toContain('inzwischen geändert')
    expect((wrapper.get('#setlist-name').element as HTMLInputElement).value).toBe('Mein Entwurf')
    await click('Alle Setlisten'); expect(leaveRequested.value).toBe(true)
    resolveLeave(false); await flushPromises(); expect(wrapper.find('#setlist-name').exists()).toBe(true)
    await click('Aktuellen Stand laden'); resolveLeave(true); await flushPromises()
    expect((wrapper.get('#setlist-name').element as HTMLInputElement).value).toBe('Freitag')
    expect(unsavedChanges.value).toBe(false)
  })
  it('shows read-only notes and missing songs without management controls', async () => {
    vi.mocked(openSetlist).mockResolvedValue({ ...setlist, canEdit: false, items: [{ ...setlist.items[0]!, song: null }] })
    await open()
    expect(wrapper.find('textarea').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Setliste speichern')
    expect(wrapper.text()).not.toContain('Reihenfolge bearbeiten')
    expect(listSongs).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Intro')
    await wrapper.get('.songbook-setlist-title').trigger('click'); await flushPromises()
    expect(openSong).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('nicht mehr verfügbar')
  })
  it('uses occurrence position and fresh song source when navigating repeated songs', async () => {
    await open(); await wrapper.get('.songbook-setlist-title').trigger('click'); await flushPromises()
    expect(wrapper.get('.songbook-sheet').text()).toContain('Test')
    vi.mocked(openSong).mockResolvedValue({ ...song, content: '[D]Aktuelle Version', revision: 'b'.repeat(64), canEdit: true })
    await click('Nächstes Lied')
    expect(openSong).toHaveBeenCalledTimes(2)
    expect(wrapper.get('.songbook-preview').text()).toContain('Position 2 / 2')
    expect(wrapper.get('.songbook-preview').text()).toContain('Zugabe')
    expect(wrapper.findAll('.songbook-sheet-lyric').map(part => part.element.textContent).join('')).toBe('Aktuelle Version')
    await click('Reihenfolge bearbeiten')
    await dragSetlist(wrapper.element, 2, 1)
    expect(wrapper.get('.songbook-preview').text()).toContain('Position 1 / 2')
  })
  it('ignores a late preview response after another song was selected', async () => {
    let resolve!: (value: Awaited<ReturnType<typeof openSong>>) => void
    vi.mocked(openSong).mockImplementationOnce(() => new Promise(done => { resolve = done }))
    await open(); await wrapper.get('.songbook-setlist-title').trigger('click'); await flushPromises()
    await click('Nächstes Lied')
    resolve({ ...song, content: '[D]Stale', revision: 'c'.repeat(64), canEdit: true }); await flushPromises()
    expect(wrapper.get('.songbook-sheet').text()).not.toContain('Stale')
  })
  it('confirms deletion and submits the loaded revision', async () => {
    await open(); await click('Setliste löschen')
    expect(deleteSetlist).not.toHaveBeenCalled()
    expect(wrapper.get('[role="dialog"]').text()).toContain('Lieddateien bleiben erhalten')
    vi.mocked(deleteSetlist).mockResolvedValue(); await click('Endgültig löschen')
    expect(deleteSetlist).toHaveBeenCalledWith(1, 3)
    expect(wrapper.find('#setlist-name').exists()).toBe(false)
  })
  it('creates a setlist in the selected library', async () => {
    wrapper = mount(Setlists, { props: { library: { id: 2, folderId: 20, name: 'Band', canImport: false } } })
    await flushPromises(); await wrapper.get('#setlist-new-name').setValue('Neue Probe')
    vi.mocked(createSetlist).mockResolvedValue({ ...setlist, name: 'Neue Probe', items: [] })
    await wrapper.get('form').trigger('submit'); await flushPromises()
    expect(createSetlist).toHaveBeenCalledWith(2, 'Neue Probe')
    expect(wrapper.find('#setlist-name').exists()).toBe(true)
  })
})
