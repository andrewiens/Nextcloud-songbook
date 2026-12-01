// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import SongLibrary from '../../src/components/SongLibrary.vue'
import { importSong, listSongs, openSong, LibraryApiError, type SongContent } from '../../src/services/libraryApi'
import { leaveRequested, resolveLeave, unsavedChanges } from '../../src/state/editor'

vi.mock('../../src/services/libraryApi', async (original) => ({ ...await original<object>(), importSong: vi.fn(), listSongs: vi.fn(), openSong: vi.fn() }))
vi.mock('@nextcloud/l10n', () => ({ translate: (_app: string, text: string) => text }))
vi.mock('@nextcloud/vue/components/NcButton', () => ({ default: { template: '<button><slot /></button>' } }))
const library = { id: 1, name: 'Band', folderId: 42, canImport: true }
const song = { id: 7, fileId: 70, filename: 'Test.cho', title: 'Test song', artist: 'Band', key: 'D', version: 'v1', revision: 'a'.repeat(64), canEdit: true }
let wrapper: VueWrapper | undefined

beforeEach(() => {
  resolveLeave(false); unsavedChanges.value = false
  vi.mocked(listSongs).mockReset().mockResolvedValue({ songs: [song], warnings: [] })
  vi.mocked(openSong).mockReset().mockResolvedValue({ ...song, content: '[D]Test' })
  vi.mocked(importSong).mockReset().mockResolvedValue({ ...song, content: '[D]Test' })
})
afterEach(() => { wrapper?.unmount(); wrapper = undefined; resolveLeave(false); vi.useRealTimers() })

async function click(label: string): Promise<void> {
  await wrapper!.findAll('button').find(button => button.text() === label)!.trigger('click')
  await flushPromises()
}

async function chooseFile(name: string, content: string): Promise<void> {
  const input = wrapper!.get('input[type="file"]')
  const file = { name, size: new TextEncoder().encode(content).byteLength, arrayBuffer: async () => new TextEncoder().encode(content).buffer }
  Object.defineProperty(input.element, 'files', { configurable: true, value: [file] })
  await input.trigger('change')
  await flushPromises()
}

describe('song library interactions', () => {
  it('shows read-only access without an import control and renders source as text', async () => {
    const content = '<img src=x onerror=alert(1)>\n{title: <script>alert(2)</script>}'
    vi.mocked(openSong).mockResolvedValue({ ...song, content, canEdit: false })
    wrapper = mount(SongLibrary, { props: { library: { ...library, canImport: false } } })
    await flushPromises()
    expect(wrapper.find('input[type="file"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Lesezugriff')
    await wrapper.get('.songbook-song').trigger('click')
    await flushPromises()
    expect(wrapper.get('.songbook-sheet').text()).toContain('<script>alert(2)</script>')
    expect(wrapper.find('.songbook-sheet img, .songbook-sheet script').exists()).toBe(false)
    await wrapper.get('.songbook-song').trigger('dblclick'); await flushPromises()
    expect(wrapper.find('textarea').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Quelltext bearbeiten')
    expect(wrapper.find('.songbook-library-songs').exists()).toBe(true)
  })

  it.each(['double click', 'edit button'])('previews beside the list, edits via %s and protects unsaved changes', async method => {
    wrapper = mount(SongLibrary, { props: { library } })
    await flushPromises()
    await wrapper.get('.songbook-song').trigger('click'); await flushPromises()
    expect(wrapper.get('.songbook-library-preview .songbook-sheet').text()).toContain('Test')
    expect(wrapper.find('.songbook-library-songs').exists()).toBe(true)
    expect(wrapper.get('.songbook-song').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('textarea').exists()).toBe(false)
    if (method === 'double click') await wrapper.get('.songbook-song').trigger('dblclick')
    else await click('Quelltext bearbeiten')
    await flushPromises()
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('[D]Test')
    expect(openSong).toHaveBeenCalledTimes(1)
    await wrapper.get('textarea').setValue('[G]Mein Entwurf')
    await click('Zur Bibliothek')
    expect(leaveRequested.value).toBe(true)
    resolveLeave(false); await flushPromises()
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('[G]Mein Entwurf')
    await click('Zur Bibliothek'); resolveLeave(true); await flushPromises()
    expect(wrapper.find('textarea').exists()).toBe(false)
    expect(wrapper.get('.songbook-library-preview .songbook-sheet').text()).not.toContain('Mein Entwurf')
    expect(wrapper.get('.songbook-song').attributes('aria-pressed')).toBe('true')
    expect(unsavedChanges.value).toBe(false)
  })

  it('honors a double click while the preview is loading without duplicate requests', async () => {
    let finish!: (value: SongContent) => void
    vi.mocked(openSong).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    wrapper = mount(SongLibrary, { props: { library } }); await flushPromises()
    const row = wrapper.get('.songbook-song')
    await row.trigger('click'); await row.trigger('click'); await row.trigger('dblclick')
    expect(openSong).toHaveBeenCalledTimes(1)
    expect(vi.mocked(openSong).mock.calls[0]?.[1]?.aborted).toBe(false)
    expect(wrapper.find('textarea').exists()).toBe(false)
    finish({ ...song, content: '[D]Delayed source' }); await flushPromises()
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('[D]Delayed source')
  })

  it('ignores an older double-click request after the user previews another song', async () => {
    vi.mocked(listSongs).mockResolvedValue({ songs: [song, { ...song, id: 8, title: 'Second' }], warnings: [] })
    let finish!: (value: SongContent) => void
    vi.mocked(openSong).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
      .mockResolvedValueOnce({ ...song, id: 8, content: 'Current source' })
    wrapper = mount(SongLibrary, { props: { library } })
    await flushPromises()
    await wrapper.findAll('.songbook-song')[0]!.trigger('click')
    await wrapper.findAll('.songbook-song')[0]!.trigger('dblclick')
    await wrapper.findAll('.songbook-song')[1]!.trigger('click')
    await flushPromises()
    finish({ ...song, content: 'Stale source' })
    await flushPromises()
    expect(wrapper.findAll('.songbook-sheet-lyric').map(item => item.element.textContent).join('')).toBe('Current source')
    expect(vi.mocked(openSong).mock.calls[0]?.[1]?.aborted).toBe(true)
    expect(wrapper.find('textarea').exists()).toBe(false)
  })

  it('clears source and metadata immediately after the server denies access', async () => {
    wrapper = mount(SongLibrary, { props: { library } })
    await flushPromises()
    await wrapper.get('.songbook-song').trigger('click')
    await flushPromises()
    expect(wrapper.find('.songbook-sheet').exists()).toBe(true)
    await click('Lieder aktualisieren')
    vi.mocked(openSong).mockRejectedValue(new LibraryApiError(404))
    await wrapper.get('.songbook-song').trigger('click')
    await flushPromises()
    expect(wrapper.find('.songbook-sheet').exists()).toBe(false)
    expect(wrapper.find('.songbook-song').exists()).toBe(false)
    expect(wrapper.emitted('unavailable')).toHaveLength(1)
  })

  it('debounces searching and clears results from the previous query', async () => {
    vi.useFakeTimers()
    wrapper = mount(SongLibrary, { props: { library } })
    await flushPromises()
    await wrapper.get('input[type="search"]').setValue('Grüße')
    expect(wrapper.find('.songbook-song').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(250)
    await flushPromises()
    expect(listSongs).toHaveBeenLastCalledWith(1, 'Grüße', 'title', expect.any(AbortSignal))
  })

  it('cancels a queued search before opening a new draft', async () => {
    vi.useFakeTimers()
    wrapper = mount(SongLibrary, { props: { library } })
    await flushPromises()
    await wrapper.get('input[type="search"]').setValue('Pending search')
    await wrapper.findAll('button').find(button => button.text() === 'Neues Lied')!.trigger('click')
    await wrapper.get('textarea').setValue('[G]Unsaved draft')
    await vi.advanceTimersByTimeAsync(300)
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('[G]Unsaved draft')
    expect(listSongs).toHaveBeenCalledTimes(1)
    await click('Zur Bibliothek'); resolveLeave(true); await flushPromises()
    expect(listSongs).toHaveBeenLastCalledWith(1, 'Pending search', 'title', expect.any(AbortSignal))
    expect(wrapper.find('.songbook-library-songs').exists()).toBe(true)
    expect(wrapper.find('textarea').exists()).toBe(false)
  })

  it('imports the exact source and opens the new song', async () => {
    wrapper = mount(SongLibrary, { props: { library } })
    await flushPromises()
    const original = '\uFEFF{future: unchanged}\r\n[D]Grüße\r\n'
    await chooseFile('Test.cho', original)
    expect(importSong).toHaveBeenCalledWith(1, 'Test.cho', original, expect.any(AbortSignal))
    expect(wrapper.find('.songbook-sheet').exists()).toBe(true)
    expect(wrapper.get('.songbook-sheet-chord').text()).toBe('D')
  })

  it('rejects invalid local files before uploading and reports collisions', async () => {
    wrapper = mount(SongLibrary, { props: { library } })
    await flushPromises()
    await chooseFile('bad.txt', 'text')
    expect(importSong).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain('Endung')
    vi.mocked(importSong).mockRejectedValue(new LibraryApiError(409))
    await chooseFile('duplicate.cho', 'text')
    expect(wrapper.get('[role="alert"]').text()).toContain('nicht überschrieben')
    expect(wrapper.text()).not.toContain('Die Datei wurde importiert.')
  })

  it('aborts in-flight requests when switching libraries', async () => {
    vi.mocked(listSongs).mockReturnValueOnce(new Promise(() => {}))
    wrapper = mount(SongLibrary, { props: { library } })
    const oldSignal = vi.mocked(listSongs).mock.calls[0]?.[3]
    await wrapper.setProps({ library: { ...library, id: 2 } })
    await flushPromises()
    expect(oldSignal?.aborted).toBe(true)
    expect(listSongs).toHaveBeenLastCalledWith(2, '', 'title', expect.any(AbortSignal))
  })
})
