// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import PerformanceView from '../../src/components/PerformanceView.vue'
import { LibraryApiError, openSong } from '../../src/services/libraryApi'
import { openSetlist, type Setlist } from '../../src/services/setlistApi'
import { openSharedSetlist, openSharedSong } from '../../src/services/shareApi'

vi.mock('../../src/services/libraryApi', async original => ({ ...await original<object>(), openSong: vi.fn() }))
vi.mock('../../src/services/setlistApi', () => ({ openSetlist: vi.fn() }))
vi.mock('../../src/services/shareApi', () => ({ openSharedSetlist: vi.fn(), openSharedSong: vi.fn() }))
vi.mock('@nextcloud/vue/components/NcButton', () => ({ default: { template: '<button><slot /></button>' } }))
const song = { id: 7, fileId: 70, title: 'Abendklang', filename: 'test.cho', artist: 'Testband', key: 'G', version: 'v1', content: '[G]Test', revision: 'a'.repeat(64), canEdit: false }
const setlist: Setlist = { id: 1, libraryId: 2, name: 'Freitag', revision: 3, createdAt: 1, updatedAt: 2, canEdit: false, items: [
  { id: 10, songId: 7, notes: 'Intro', position: 0, song }, { id: 11, songId: 7, notes: 'Zugabe', position: 1, song },
] }
let wrapper: VueWrapper
let fullElement: Element | null = null
let fullscreenAvailable = true
let compactLayout = false
const overrides: Array<[object, string, PropertyDescriptor | undefined]> = []
function override(target: object, key: string, descriptor: PropertyDescriptor): void {
  overrides.push([target, key, Object.getOwnPropertyDescriptor(target, key)])
  Object.defineProperty(target, key, { configurable: true, ...descriptor })
}
const requestFull = vi.fn(() => { fullElement = document.querySelector('.songbook-performance'); document.dispatchEvent(new Event('fullscreenchange')); return Promise.resolve() })
const exitFull = vi.fn(() => { fullElement = null; document.dispatchEvent(new Event('fullscreenchange')); return Promise.resolve() })
override(HTMLDialogElement.prototype, 'showModal', { value: function (this: HTMLDialogElement) { this.open = true } })
override(HTMLDialogElement.prototype, 'close', { value: function (this: HTMLDialogElement) { this.open = false } })
override(HTMLElement.prototype, 'requestFullscreen', { value: requestFull })
override(document, 'fullscreenEnabled', { get: () => fullscreenAvailable })
override(document, 'fullscreenElement', { get: () => fullElement })
override(document, 'exitFullscreen', { value: exitFull })
override(window, 'matchMedia', { value: () => ({ matches: compactLayout, addEventListener: vi.fn(), removeEventListener: vi.fn() }) })
afterAll(() => { for (const [object, key, descriptor] of overrides.reverse()) { if (descriptor) Object.defineProperty(object, key, descriptor); else Reflect.deleteProperty(object, key) } })
async function click(label: string): Promise<void> {
  const element = [...document.querySelectorAll('button')].find(button => button.getAttribute('aria-label') === label || button.textContent?.trim() === label)!
  element.click(); await flushPromises()
}
async function open(startItemId?: number): Promise<void> {
  wrapper = mount(PerformanceView, { attachTo: document.body, props: { setlistId: 1, startItemId } })
  await flushPromises()
}
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); fullElement = null; fullscreenAvailable = true; compactLayout = false; vi.mocked(openSetlist).mockResolvedValue(setlist); vi.mocked(openSong).mockResolvedValue(song) })
afterEach(() => { wrapper?.unmount(); vi.restoreAllMocks(); document.body.innerHTML = '' })

describe('performance reading view', () => {
  it('opens the left song list, distinguishes repeated positions and marks the current song', async () => {
    await open()
    expect(document.querySelector('nav')).toBeNull()
    expect(document.querySelector('select')).toBeNull()
    await click('Liedliste umschalten')
    const nav = document.querySelector('nav')!
    expect(nav.textContent).toContain('Intro'); expect(nav.textContent).toContain('Zugabe')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Position 1: Abendklang')
    await click('Position 2: Abendklang')
    expect(document.querySelector('.songbook-performance-note')!.textContent).toBe('Zugabe')
    expect(nav.querySelector('[aria-current="true"]')?.getAttribute('aria-label')).toBe('Position 2: Abendklang')
    expect(document.querySelector('[aria-label="Nächstes Lied"]')?.hasAttribute('disabled')).toBe(true)
    expect(document.querySelector('[aria-label="Vorheriges Lied"]')!.textContent?.trim()).toBe('')
    await click('Liedliste schließen')
    expect(document.querySelector('nav')).toBeNull()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Liedliste umschalten')
  })
  it('closes the mobile drawer after selection and restores access to the song sheet', async () => {
    compactLayout = true
    await open(); await click('Liedliste umschalten')
    expect(document.querySelector('main')!.hasAttribute('inert')).toBe(true)
    expect(document.querySelector('.songbook-performance-menu-backdrop')).not.toBeNull()
    await click('Position 2: Abendklang')
    expect(document.querySelector('nav')).toBeNull()
    expect(document.querySelector('main')!.hasAttribute('inert')).toBe(false)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Liedliste umschalten')
    expect(document.body.textContent).toContain('Position 2 / 2')
  })
  it('uses the anonymous link grant for the setlist and each fresh song load', async () => {
    const token = 'a'.repeat(64)
    vi.mocked(openSharedSetlist).mockResolvedValue(setlist)
    vi.mocked(openSharedSong).mockResolvedValue(song)
    wrapper = mount(PerformanceView, { attachTo: document.body, props: { setlistId: 1, startItemId: 11, publicToken: token } }); await flushPromises()
    expect(openSharedSetlist).toHaveBeenCalledWith(token, expect.any(AbortSignal))
    expect(openSharedSong).toHaveBeenCalledWith(token, 7, expect.any(AbortSignal))
    expect(openSetlist).not.toHaveBeenCalled(); expect(openSong).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('Position 2 / 2')
    vi.mocked(openSharedSong).mockRejectedValue(new LibraryApiError(404))
    await click('Vorheriges Lied')
    expect(document.querySelector('.songbook-sheet')).toBeNull()
    expect(document.body.textContent).toContain('nicht mehr verfügbar')
  })
  it('loads the saved setlist and selected occurrence for a reader without editing controls', async () => {
    await open(11)
    expect(openSetlist).toHaveBeenCalledWith(1, expect.any(AbortSignal))
    expect(document.querySelector('dialog')!.open).toBe(true)
    expect(document.body.textContent).toContain('Position 2 / 2')
    expect(document.querySelector('.songbook-performance-note')!.textContent).toBe('Zugabe')
    expect(document.querySelector('textarea')).toBeNull()
    expect(document.body.textContent).not.toContain('Speichern')
    await click('Auftritt beenden'); expect(wrapper.emitted('close')).toHaveLength(1)
  })
  it('navigates repeated songs using fresh content and keeps notes tied to positions', async () => {
    await open()
    vi.mocked(openSong).mockResolvedValue({ ...song, content: '[D]Aktuell' })
    await click('Nächstes Lied')
    expect(openSong).toHaveBeenCalledTimes(2)
    expect(document.querySelector('.songbook-sheet')!.textContent).toContain('Aktuell')
    expect(document.querySelector('.songbook-performance-note')!.textContent).toBe('Zugabe')
    await click('Vorheriges Lied')
    expect(document.querySelector('.songbook-performance-note')!.textContent).toBe('Intro')
  })
  it('rejects late song responses after navigation', async () => {
    let resolve!: (value: typeof song) => void
    vi.mocked(openSong).mockImplementationOnce(() => new Promise(done => { resolve = done }))
    await open(); await click('Nächstes Lied')
    resolve({ ...song, content: '[C]Veraltet' }); await flushPromises()
    expect(document.querySelector('.songbook-sheet')!.textContent).not.toContain('Veraltet')
  })
  it('clears old lyrics after access loss and allows retry and skipping', async () => {
    await open()
    vi.mocked(openSong).mockRejectedValueOnce(new LibraryApiError(404))
    await click('Nächstes Lied')
    expect(document.querySelector('.songbook-sheet')).toBeNull()
    expect(document.body.textContent).toContain('nicht mehr verfügbar')
    expect(document.body.textContent).toContain('Position 2 / 2')
    await click('Lied neu laden')
    expect(document.querySelector('.songbook-sheet')).not.toBeNull()
  })
  it('does not fetch songs when the saved setlist is inaccessible', async () => {
    vi.mocked(openSetlist).mockRejectedValue(new LibraryApiError(403))
    await open()
    expect(openSong).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('Setliste kann nicht geöffnet werden')
  })
  it('bounds and persists only the font preference and ignores corrupt storage', async () => {
    localStorage.setItem('songbook.performance.fontSize', '900')
    await open(); expect(document.querySelector('output')!.textContent).toBe('24 px')
    for (let i = 0; i < 12; i++) await click('Schrift vergrößern')
    expect(document.querySelector('output')!.textContent).toBe('40 px')
    expect(localStorage.getItem('songbook.performance.fontSize')).toBe('40')
    expect(localStorage.length).toBe(1)
    for (let i = 0; i < 16; i++) await click('Schrift verkleinern')
    expect(document.querySelector('output')!.textContent).toBe('16 px')
    wrapper.unmount(); await open()
    expect(document.querySelector('output')!.textContent).toBe('16 px')
  })
  it('keeps reading and font controls usable when preference storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError') })
    await open()
    expect(document.querySelector('output')!.textContent).toBe('24 px')
    await click('Schrift vergrößern')
    expect(document.querySelector('output')!.textContent).toBe('26 px')
    expect(document.querySelector('.songbook-sheet')).not.toBeNull()
  })
  it('retries a failed setlist request and handles a now empty list', async () => {
    vi.mocked(openSetlist).mockRejectedValueOnce(new Error('Offline'))
    await open()
    expect(document.querySelector('.songbook-sheet')).toBeNull()
    vi.mocked(openSetlist).mockResolvedValueOnce({ ...setlist, items: [] })
    await click('Setliste erneut laden')
    expect(document.body.textContent).toContain('noch keine Lieder')
    expect(document.querySelector<HTMLButtonElement>('[aria-label="Nächstes Lied"]')!.disabled).toBe(true)
    expect(openSong).not.toHaveBeenCalled()
  })
  it('recovers from a connection failure without showing the preceding song', async () => {
    await open()
    vi.mocked(openSong).mockRejectedValueOnce(new Error('Network unavailable'))
    await click('Nächstes Lied')
    expect(document.querySelector('.songbook-sheet')).toBeNull()
    expect(document.body.textContent).toContain('Prüfe deine Verbindung')
    await click('Lied neu laden')
    expect(document.querySelector('.songbook-sheet')).not.toBeNull()
    expect(document.querySelector('.songbook-error')).toBeNull()
  })
  it('aborts an unfinished setlist load when the reading view closes', async () => {
    let finish!: (value: Setlist) => void
    vi.mocked(openSetlist).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    await open()
    const signal = vi.mocked(openSetlist).mock.calls[0]![1]!
    await click('Auftritt beenden')
    expect(signal.aborted).toBe(true)
    wrapper.unmount(); finish(setlist); await flushPromises()
    expect(openSong).not.toHaveBeenCalled()
    expect(document.querySelector('dialog')).toBeNull()
  })
  it('enters and exits native fullscreen and keeps the reader usable on rejection', async () => {
    await open(); await click('Vollbild')
    expect(requestFull).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).toContain('Vollbild verlassen')
    await click('Vollbild verlassen'); expect(exitFull).toHaveBeenCalledTimes(1)
    requestFull.mockRejectedValueOnce(new Error('Not permitted'))
    await click('Vollbild')
    expect(document.body.textContent).toContain('große Leseansicht bleibt geöffnet')
    await click('Auftritt beenden'); expect(wrapper.emitted('close')).toHaveLength(1)
  })
  it('keeps navigation usable when browser fullscreen is unavailable', async () => {
    fullscreenAvailable = false
    await open()
    expect([...document.querySelectorAll('button')].some(button => button.textContent?.trim() === 'Vollbild')).toBe(false)
    expect(document.body.textContent).toContain('Browser-Vollbild ist hier nicht verfügbar')
    await click('Nächstes Lied')
    expect(document.body.textContent).toContain('Position 2 / 2')
    expect(requestFull).not.toHaveBeenCalled()
  })
  it('keeps arrow shortcuts out of the song menu and uses Escape to close the menu before the reader', async () => {
    await open()
    const dialog = document.querySelector('dialog')!
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await flushPromises()
    expect(document.body.textContent).toContain('Position 2 / 2')
    await click('Liedliste umschalten')
    document.querySelector('nav button')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); await flushPromises()
    expect(document.body.textContent).toContain('Position 2 / 2')
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await flushPromises()
    expect(document.querySelector('nav')).toBeNull()
    expect(wrapper.emitted('close')).toBeUndefined()
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await flushPromises()
    expect(wrapper.emitted('close')).toHaveLength(1)
    dialog.dispatchEvent(new Event('cancel', { cancelable: true })); await flushPromises()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
