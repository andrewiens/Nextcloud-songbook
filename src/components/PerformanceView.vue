<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import SongSheet from './SongSheet.vue'
import type { Transposition } from '../chordpro/transpose'
import SetlistSongPicker from './SetlistSongPicker.vue'
import { LibraryApiError, openSong, type Song, type SongContent } from '../services/libraryApi'
import { openSetlist, saveSetlist, type ItemInput, type Setlist } from '../services/setlistApi'
import { openSharedSetlist, openSharedSong, saveSharedSetlist } from '../services/shareApi'
import { useSetlistDrag } from '../composables/useSetlistDrag'

const props = defineProps<{ setlistId: number; startItemId?: number; publicToken?: string }>()
const emit = defineEmits<{ close: []; updated: [setlist: Setlist] }>()
const dialog = ref<HTMLDialogElement>()
const screen = ref<HTMLElement>()
const sheetArea = ref<HTMLElement>()
const songMenu = ref<HTMLElement>()
const itemList = ref<HTMLOListElement>()
const menuOpen = ref(false)
const displayControls = ref<HTMLElement>()
const displayOpen = ref(false)
const compactMenu = ref(false)
const adding = ref(false)
const sorting = ref(false)
const setlistLoading = ref(false)
const setlistSaving = ref(false)
const stale = ref(false)
const changeError = ref('')
const changeNotice = ref('')
const picker = ref<InstanceType<typeof SetlistSongPicker>>()
const listBusy = computed(() => setlistLoading.value || setlistSaving.value)
const editable = computed(() => Boolean(setlist.value?.canEdit) && !listBusy.value && !stale.value)
let compactQuery: MediaQueryList | undefined
const setlist = ref<Setlist>()
const index = ref(0)
const song = ref<SongContent>()
const transpositions = ref<Record<number, Transposition>>({})
const loading = ref(true)
const listError = ref('')
const songError = ref('')
const fullscreen = ref(false)
const fullscreenSupported = ref(false)
const fullscreenPending = ref(false)
const fullscreenError = ref('')
const closing = ref(false)
const fontKey = 'songbook.performance.fontSize'
function readFontSize(): number {
  try {
    const size = Number(localStorage.getItem(fontKey))
    if (Number.isInteger(size) && size >= 16 && size <= 40) return size
  } catch { /* A blocked preference store must not prevent reading songs. */ }
  return 24
}
const fontSize = ref(readFontSize())
const current = computed(() => setlist.value?.items[index.value])
const count = computed(() => setlist.value?.items.length ?? 0)
const currentTitle = computed(() => song.value?.title || current.value?.song?.title || 'Lied nicht verfügbar')
const { drag, startDrag, dragOver, finishDrag, cancelDrag } = useSetlistDrag(
  () => itemList.value,
  () => menuOpen.value && sorting.value && !adding.value && editable.value && count.value > 1,
  (from, to) => { void moveSong(setlist.value!.items.findIndex(item => item.id === from), setlist.value!.items.findIndex(item => item.id === to)) },
)
let request: AbortController | undefined
let listRequest: AbortController | undefined
let active = true

function syncMenuLayout(): void { compactMenu.value = compactQuery?.matches ?? false }
function focusMenuToggle(): void { screen.value?.querySelector<HTMLButtonElement>('.songbook-performance-menu-toggle')?.focus() }
function closeMenu(): void { menuOpen.value = false; adding.value = false; sorting.value = false; focusMenuToggle() }
async function toggleMenu(): Promise<void> {
  if (menuOpen.value) { closeMenu(); return }
  displayOpen.value = false
  menuOpen.value = true
  await nextTick()
  songMenu.value?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus()
}
async function chooseSong(position: number): Promise<void> {
  if (listBusy.value) return
  if (compactMenu.value) closeMenu()
  await showSong(position)
}
function focusDisplayToggle(): void { screen.value?.querySelector<HTMLButtonElement>('.songbook-performance-display-toggle')?.focus() }
function closeDisplay(): void { displayOpen.value = false; focusDisplayToggle() }
function toggleDisplay(): void {
  if (displayOpen.value) { closeDisplay(); return }
  if (menuOpen.value) closeMenu()
  displayOpen.value = true
  focusDisplayToggle()
}
function cancelDialog(): void { if (displayOpen.value) closeDisplay(); else if (menuOpen.value) closeMenu(); else void close() }
watch([menuOpen, index], async () => {
  if (!menuOpen.value) return
  await nextTick()
  songMenu.value?.querySelector('[aria-current="true"]')?.scrollIntoView?.({ block: 'nearest' })
})

function changeFont(delta: number): void {
  fontSize.value = Math.max(16, Math.min(40, fontSize.value + delta))
  try { localStorage.setItem(fontKey, String(fontSize.value)) } catch { /* In-memory preference still works. */ }
}
async function showSong(position: number): Promise<void> {
  const item = setlist.value?.items[position]
  if (!item) return
  request?.abort()
  const pending = request = new AbortController()
  index.value = position; song.value = undefined; songError.value = ''; loading.value = true
  if (sheetArea.value) sheetArea.value.scrollTop = 0
  try {
    const result = props.publicToken ? await openSharedSong(props.publicToken, item.songId, pending.signal) : await openSong(item.songId, pending.signal)
    if (active && !pending.signal.aborted) song.value = result
  } catch (cause) {
    if (active && !pending.signal.aborted) {
      songError.value = cause instanceof LibraryApiError && [403, 404].includes(cause.status)
        ? 'Dieses Lied ist nicht mehr verfügbar. Du kannst es überspringen oder erneut laden.'
        : 'Das Lied konnte nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.'
    }
  } finally {
    if (active && !pending.signal.aborted) {
      loading.value = false
      await nextTick()
      if (!pending.signal.aborted && sheetArea.value) sheetArea.value.scrollTop = 0
    }
  }
}
async function load(preserve = false): Promise<void> {
  if (setlistSaving.value) return
  const previousId = preserve ? current.value?.id : props.startItemId
  const previousIndex = preserve ? index.value : 0
  listRequest?.abort(); request?.abort()
  const pending = listRequest = new AbortController()
  setlistLoading.value = true; loading.value = true; listError.value = ''; songError.value = ''
  changeError.value = ''; changeNotice.value = ''; adding.value = false; sorting.value = false
  song.value = undefined; setlist.value = undefined
  try {
    const result = props.publicToken ? await openSharedSetlist(props.publicToken, pending.signal) : await openSetlist(props.setlistId, pending.signal)
    if (!active || pending.signal.aborted) return
    setlist.value = result; stale.value = false; setlistLoading.value = false
    const start = result.items.findIndex(item => item.id === previousId)
    index.value = start < 0 ? Math.max(0, Math.min(previousIndex, result.items.length - 1)) : start
    emit('updated', result)
    if (result.items.length) await showSong(index.value)
    else loading.value = false
    if (active && !pending.signal.aborted && preserve) changeNotice.value = 'Setliste aktualisiert.'
  } catch {
    if (active && !pending.signal.aborted) { listError.value = 'Die Setliste kann nicht geöffnet werden. Prüfe deine Verbindung und die Freigabe.'; loading.value = false }
  } finally { if (active && !pending.signal.aborted) setlistLoading.value = false }
}
async function saveItems(items: ItemInput[], message: string): Promise<void> {
  const original = setlist.value
  if (!original || !editable.value) return
  const previousId = current.value?.id
  setlistSaving.value = true; changeError.value = ''; changeNotice.value = ''
  try {
    const result = props.publicToken ? await saveSharedSetlist(props.publicToken, original.revision, original.name, items)
      : await saveSetlist(original.id, original.revision, original.name, items)
    if (!active) return
    setlist.value = result
    const position = result.items.findIndex(item => item.id === previousId)
    index.value = position < 0 ? 0 : position
    emit('updated', result)
    changeNotice.value = message
    if (position < 0 && result.items.length) await showSong(0)
  } catch (cause) {
    if (!active) return
    stale.value = true
    changeError.value = cause instanceof LibraryApiError && cause.status === 409
      ? 'Die Setliste wurde inzwischen geändert. Bitte den aktuellen Stand laden und die Änderung erneut ausführen.'
      : 'Die Änderung konnte nicht bestätigt werden. Bitte den aktuellen Stand laden und Verbindung sowie Berechtigung prüfen.'
  } finally { setlistSaving.value = false }
}
function inputs(): ItemInput[] { return (setlist.value?.items ?? []).map(({ id, songId, notes }) => ({ id, songId, notes })) }
async function addSong(song: Song): Promise<void> {
  if (count.value >= 200) return
  await saveItems([...inputs(), { songId: song.id, notes: '' }], `„${song.title}“ hinzugefügt und gespeichert.`)
}
async function moveSong(from: number, to: number): Promise<void> {
  if (!sorting.value || !editable.value || from < 0 || to < 0 || from >= count.value || to >= count.value || from === to) return
  const items = inputs()
  items.splice(to, 0, items.splice(from, 1)[0]!)
  await saveItems(items, 'Reihenfolge gespeichert.')
}
async function showPicker(): Promise<void> {
  if (!editable.value || count.value >= 200) return
  adding.value = true; sorting.value = false
  await nextTick(); picker.value?.focus()
}
function protectSave(event: BeforeUnloadEvent): void {
  if (setlistSaving.value) { event.preventDefault(); event.returnValue = '' }
}
function syncFullscreen(): void { fullscreen.value = document.fullscreenElement === screen.value }
async function toggleFullscreen(): Promise<void> {
  const target = screen.value
  if (!target || !fullscreenSupported.value || fullscreenPending.value) return
  fullscreenPending.value = true; fullscreenError.value = ''
  try {
    if (document.fullscreenElement === target) await document.exitFullscreen()
    else await target.requestFullscreen()
    if (!active && document.fullscreenElement === target) await document.exitFullscreen()
    if (active) syncFullscreen()
  } catch { if (active) fullscreenError.value = 'Vollbild ist momentan nicht möglich. Die große Leseansicht bleibt geöffnet.' }
  finally { fullscreenPending.value = false }
}
async function close(): Promise<void> {
  if (closing.value || setlistSaving.value) return
  closing.value = true; request?.abort(); listRequest?.abort()
  try { if (document.fullscreenElement === screen.value) await document.exitFullscreen() } catch { /* Always keep an exit from the reading view. */ }
  emit('close')
}
function keyboard(event: KeyboardEvent): void {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return
  if (event.key === 'Escape' && displayOpen.value) { event.preventDefault(); closeDisplay(); return }
  if (event.key === 'Escape' && menuOpen.value) { event.preventDefault(); closeMenu(); return }
  if (event.key === 'Escape' && !fullscreen.value) { event.preventDefault(); void close(); return }
  if (listBusy.value) return
  const target = event.target as HTMLElement | null
  if (target?.closest('input, select, textarea, [contenteditable="true"], .songbook-performance-menu, .songbook-performance-display')) return
  if (event.key === 'ArrowLeft' && index.value > 0) { event.preventDefault(); void showSong(index.value - 1) }
  if (event.key === 'ArrowRight' && index.value < count.value - 1) { event.preventDefault(); void showSong(index.value + 1) }
}
onMounted(() => {
  compactQuery = window.matchMedia?.('(max-width: 900px)')
  syncMenuLayout()
  compactQuery?.addEventListener('change', syncMenuLayout)
  dialog.value?.showModal()
  fullscreenSupported.value = Boolean(document.fullscreenEnabled && screen.value?.requestFullscreen)
  document.addEventListener('fullscreenchange', syncFullscreen)
  window.addEventListener('beforeunload', protectSave)
  void load()
})
onBeforeUnmount(() => {
  active = false; request?.abort(); listRequest?.abort()
  document.removeEventListener('fullscreenchange', syncFullscreen)
  window.removeEventListener('beforeunload', protectSave)
  compactQuery?.removeEventListener('change', syncMenuLayout)
  if (document.fullscreenElement === screen.value) void document.exitFullscreen().catch(() => {})
  if (dialog.value?.open) dialog.value.close()
})
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="songbook-performance-dialog"
      aria-label="Auftrittsmodus"
      @cancel.prevent="cancelDialog"
      @keydown="keyboard"
    >
      <div
        ref="screen"
        class="songbook-performance"
        :style="{ '--songbook-stage-font': `${fontSize}px` }"
      >
        <header class="songbook-performance-header">
          <div class="songbook-performance-heading">
            <NcButton
              class="songbook-performance-menu-toggle"
              aria-label="Liedliste umschalten"
              aria-controls="songbook-performance-menu"
              :aria-expanded="menuOpen"
              @click="toggleMenu"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              ><path d="M4 6h16M4 12h16M4 18h16" /></svg>
              Liedliste
            </NcButton>
            <div class="songbook-performance-title">
              <h1>{{ setlist?.name || 'Auftrittsmodus' }}</h1>
              <p class="songbook-muted">
                <span
                  role="status"
                  aria-live="polite"
                >{{ count ? `Position ${index + 1} / ${count}` : 'Keine Position' }}</span>
                <span class="songbook-performance-keyboard-hint"> · Pfeiltasten wechseln das Lied</span>
              </p>
            </div>
          </div>
          <div class="songbook-performance-tools">
            <NcButton
              class="songbook-performance-display-toggle"
              aria-controls="songbook-performance-display"
              :aria-expanded="displayOpen"
              @click="toggleDisplay"
            >
              Anzeige
              <svg
                class="songbook-performance-display-chevron"
                :class="{ 'is-open': displayOpen }"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              ><path d="m6 9 6 6 6-6" /></svg>
            </NcButton>
            <NcButton
              v-if="fullscreenSupported"
              :disabled="fullscreenPending"
              @click="toggleFullscreen"
            >
              {{ fullscreen ? 'Vollbild verlassen' : 'Vollbild' }}
            </NcButton>
            <NcButton
              :disabled="closing || setlistSaving"
              @click="close"
            >
              Auftritt beenden
            </NcButton>
          </div>
          <section
            v-show="displayOpen"
            id="songbook-performance-display"
            class="songbook-performance-display"
            aria-label="Anzeige einstellen"
          >
            <div
              class="songbook-performance-font"
              role="group"
              aria-label="Schriftgröße"
            >
              <strong>Schriftgröße</strong>
              <NcButton
                :disabled="fontSize <= 16"
                aria-label="Schrift verkleinern"
                @click="changeFont(-2)"
              >
                A−
              </NcButton>
              <output aria-label="Schriftgröße">{{ fontSize }} px</output>
              <NcButton
                :disabled="fontSize >= 40"
                aria-label="Schrift vergrößern"
                @click="changeFont(2)"
              >
                A+
              </NcButton>
            </div>
            <div ref="displayControls" />
          </section>
        </header>
        <div class="songbook-performance-body">
          <nav
            v-if="menuOpen"
            id="songbook-performance-menu"
            ref="songMenu"
            class="songbook-performance-menu"
            aria-label="Liedliste im Auftrittsmodus"
          >
            <header class="songbook-performance-menu-heading">
              <h2>Liedliste</h2>
              <NcButton
                aria-label="Liedliste schließen"
                title="Liedliste schließen"
                class="songbook-performance-arrow"
                @click="closeMenu"
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                ><path d="m14 5-7 7 7 7" /></svg>
              </NcButton>
              <NcButton
                v-if="setlist?.canEdit"
                class="songbook-performance-menu-sort-toggle"
                :disabled="!editable || count < 2"
                :aria-pressed="sorting"
                @click="sorting = !sorting; adding = false"
              >
                {{ sorting ? 'Reihenfolge fertig' : 'Reihenfolge ändern' }}
              </NcButton>
            </header>
            <div class="songbook-performance-menu-content">
              <div
                v-if="changeError"
                class="songbook-error songbook-performance-menu-feedback"
                role="alert"
              >
                <p>{{ changeError }}</p>
                <NcButton
                  :disabled="listBusy"
                  @click="load(true)"
                >
                  Aktuellen Stand laden
                </NcButton>
              </div>
              <p
                v-if="setlistSaving || changeNotice"
                class="songbook-performance-menu-feedback"
                role="status"
              >
                {{ setlistSaving ? 'Setliste wird gespeichert …' : changeNotice }}
              </p>
              <template v-if="adding && setlist?.canEdit">
                <NcButton @click="adding = false">
                  Liedliste anzeigen
                </NcButton>
                <SetlistSongPicker
                  ref="picker"
                  :library-id="setlist.libraryId"
                  :public-token="publicToken"
                  :disabled="!editable || count >= 200"
                  search-id="performance-song-search"
                  @add="addSong"
                />
              </template>
              <ol
                v-else
                ref="itemList"
                class="songbook-performance-menu-items"
              >
                <li
                  v-for="(item, position) in setlist?.items"
                  :key="item.id"
                  :data-setlist-key="item.id"
                  :class="{ 'songbook-drop-target': drag?.moved && drag.target === item.id, 'songbook-dragging': drag?.moved && drag.key === item.id }"
                >
                  <button
                    v-if="sorting && setlist?.canEdit"
                    type="button"
                    class="songbook-drag"
                    :disabled="!editable"
                    :aria-label="`Position ${position + 1} ziehen`"
                    title="Zum Sortieren ziehen"
                    @pointerdown.prevent="startDrag($event, item.id)"
                    @pointermove="dragOver"
                    @pointerup="finishDrag"
                    @pointercancel="cancelDrag"
                    @lostpointercapture="cancelDrag"
                    @keydown.esc.stop.prevent="cancelDrag"
                  >
                    ⠿
                  </button>
                  <button
                    type="button"
                    :disabled="listBusy"
                    class="songbook-performance-menu-song"
                    :aria-label="`Position ${position + 1}: ${item.song?.title || 'Lied nicht verfügbar'}`"
                    :aria-current="position === index ? 'true' : undefined"
                    @click="chooseSong(position)"
                  >
                    <span class="songbook-performance-menu-number">{{ position + 1 }}.</span>
                    <span class="songbook-performance-menu-text">
                      <strong>{{ item.song?.title || 'Lied nicht verfügbar' }}</strong>
                      <small v-if="item.notes">{{ item.notes }}</small>
                    </span>
                  </button>
                </li>
              </ol>
              <p
                v-if="!count"
                class="songbook-muted"
              >
                {{ loading ? 'Setliste wird geladen …' : 'Keine Lieder verfügbar.' }}
              </p>
            </div>
            <div
              v-if="setlist?.canEdit"
              class="songbook-performance-menu-actions"
            >
              <NcButton
                :disabled="!editable || count >= 200"
                @click="showPicker"
              >
                Lied hinzufügen
              </NcButton>
            </div>
          </nav>
          <button
            v-if="menuOpen && compactMenu"
            type="button"
            class="songbook-performance-menu-backdrop"
            aria-label="Liedliste zuklappen"
            tabindex="-1"
            @click="closeMenu"
          />
          <div
            class="songbook-performance-reader"
            :inert="menuOpen && compactMenu ? true : undefined"
          >
            <main
              ref="sheetArea"
              class="songbook-performance-sheet"
              :aria-busy="loading"
              tabindex="0"
              aria-label="Aktuelles Lied"
            >
              <p
                v-if="fullscreenError"
                class="songbook-error"
                role="alert"
              >
                {{ fullscreenError }}
              </p>
              <p
                v-if="!fullscreenSupported"
                class="songbook-muted songbook-fullscreen-hint"
              >
                Browser-Vollbild ist hier nicht verfügbar. Du kannst die große Leseansicht verwenden.
              </p>
              <div
                v-if="listError"
                class="songbook-error"
                role="alert"
              >
                <p>{{ listError }}</p><NcButton @click="load(true)">
                  Setliste erneut laden
                </NcButton>
              </div>
              <template v-else-if="current">
                <p
                  v-if="current.notes"
                  class="songbook-performance-note"
                >
                  {{ current.notes }}
                </p>
                <p
                  v-if="loading"
                  role="status"
                >
                  Lied wird geladen …
                </p>
                <div
                  v-else-if="songError"
                  class="songbook-error"
                  role="alert"
                >
                  <h2>{{ currentTitle }}</h2><p>{{ songError }}</p>
                </div>
                <SongSheet
                  v-else-if="song"
                  :song-id="song.id"
                  :controls-target="displayControls"
                  :transposition="transpositions[current.id]"
                  :content="song.content"
                  :filename="song.filename"
                  @update:transposition="transpositions[current.id] = $event"
                />
              </template>
              <p
                v-else-if="loading"
                role="status"
              >
                Setliste wird geladen …
              </p>
              <p v-else>
                Diese Setliste enthält noch keine Lieder.
              </p>
            </main>
            <div class="songbook-performance-floating-controls">
              <div
                class="songbook-performance-navigation"
                role="group"
                aria-label="Liednavigation"
              >
                <NcButton
                  :disabled="listBusy || !current || index === 0"
                  class="songbook-performance-arrow"
                  variant="tertiary"
                  aria-label="Vorheriges Lied"
                  title="Vorheriges Lied"
                  @click="showSong(index - 1)"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    aria-hidden="true"
                  ><path d="m14 5-7 7 7 7" /></svg>
                </NcButton>
                <NcButton
                  :disabled="listBusy || !current || index >= count - 1"
                  class="songbook-performance-arrow"
                  aria-label="Nächstes Lied"
                  title="Nächstes Lied"
                  variant="tertiary"
                  @click="showSong(index + 1)"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    aria-hidden="true"
                  ><path d="m10 5 7 7-7 7" /></svg>
                </NcButton>
              </div>
              <NcButton
                :disabled="listBusy || loading || !current"
                class="songbook-performance-arrow songbook-performance-reload"
                variant="tertiary"
                aria-label="Lied neu laden"
                title="Lied neu laden"
                @click="showSong(index)"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  aria-hidden="true"
                ><path d="M20 7v5h-5M19.5 12a7.5 7.5 0 1 0-1.6 5M20 12l-2.5-4" /></svg>
              </NcButton>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
