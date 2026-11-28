<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import SongSheet from './SongSheet.vue'
import { LibraryApiError, openSong, type SongContent } from '../services/libraryApi'
import { openSetlist, type Setlist } from '../services/setlistApi'
import { openSharedSetlist, openSharedSong } from '../services/shareApi'

const props = defineProps<{ setlistId: number; startItemId?: number; publicToken?: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const screen = ref<HTMLElement>()
const sheetArea = ref<HTMLElement>()
const setlist = ref<Setlist>()
const index = ref(0)
const song = ref<SongContent>()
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
let request: AbortController | undefined
let active = true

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
async function load(): Promise<void> {
  request?.abort()
  const pending = request = new AbortController()
  loading.value = true; listError.value = ''; song.value = undefined; setlist.value = undefined
  try {
    const result = props.publicToken ? await openSharedSetlist(props.publicToken, pending.signal) : await openSetlist(props.setlistId, pending.signal)
    if (!active || pending.signal.aborted) return
    setlist.value = result
    const start = result.items.findIndex(item => item.id === props.startItemId)
    if (result.items.length) await showSong(start < 0 ? 0 : start)
    else loading.value = false
  } catch {
    if (active && !pending.signal.aborted) { listError.value = 'Die Setliste kann nicht geöffnet werden. Prüfe deine Verbindung und die Freigabe.'; loading.value = false }
  }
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
  if (closing.value) return
  closing.value = true; request?.abort()
  try { if (document.fullscreenElement === screen.value) await document.exitFullscreen() } catch { /* Always keep an exit from the reading view. */ }
  emit('close')
}
function keyboard(event: KeyboardEvent): void {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return
  if (event.key === 'Escape' && !fullscreen.value) { event.preventDefault(); void close(); return }
  const target = event.target as HTMLElement | null
  if (target?.closest('input, select, textarea, [contenteditable="true"]')) return
  if (event.key === 'ArrowLeft' && index.value > 0) { event.preventDefault(); void showSong(index.value - 1) }
  if (event.key === 'ArrowRight' && index.value < count.value - 1) { event.preventDefault(); void showSong(index.value + 1) }
}
onMounted(() => {
  dialog.value?.showModal()
  fullscreenSupported.value = Boolean(document.fullscreenEnabled && screen.value?.requestFullscreen)
  document.addEventListener('fullscreenchange', syncFullscreen)
  void load()
})
onBeforeUnmount(() => {
  active = false; request?.abort()
  document.removeEventListener('fullscreenchange', syncFullscreen)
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
      @cancel.prevent="close"
      @keydown="keyboard"
    >
      <div
        ref="screen"
        class="songbook-performance"
        :style="{ '--songbook-stage-font': `${fontSize}px` }"
      >
        <header class="songbook-performance-header">
          <div class="songbook-performance-title">
            <h1>{{ setlist?.name || 'Auftrittsmodus' }}</h1>
            <p class="songbook-muted">
              Leseansicht · Pfeiltasten wechseln das Lied
            </p>
          </div>
          <div
            class="songbook-performance-tools"
            aria-label="Anzeige einstellen"
          >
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
            <NcButton
              v-if="fullscreenSupported"
              :disabled="fullscreenPending"
              @click="toggleFullscreen"
            >
              {{ fullscreen ? 'Vollbild verlassen' : 'Vollbild' }}
            </NcButton>
            <NcButton
              :disabled="closing"
              @click="close"
            >
              Auftritt beenden
            </NcButton>
          </div>
        </header>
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
            <p>{{ listError }}</p><NcButton @click="load">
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
              :content="song.content"
              :filename="song.filename"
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
        <footer class="songbook-performance-footer">
          <div class="songbook-performance-navigation">
            <NcButton
              :disabled="!current || index === 0"
              aria-label="Vorheriges Lied"
              @click="showSong(index - 1)"
            >
              Zurück
            </NcButton>
            <p
              role="status"
              aria-live="polite"
            >
              {{ count ? `Position ${index + 1} / ${count}` : 'Keine Position' }}
            </p>
            <NcButton
              :disabled="!current || index >= count - 1"
              aria-label="Nächstes Lied"
              variant="primary"
              @click="showSong(index + 1)"
            >
              Weiter
            </NcButton>
          </div>
          <div
            v-if="current"
            class="songbook-performance-jump"
          >
            <label for="songbook-performance-position">Position wählen</label>
            <select
              id="songbook-performance-position"
              aria-label="Position wählen"
              :value="index"
              @change="showSong(Number(($event.target as HTMLSelectElement).value))"
            >
              <option
                v-for="(item, position) in setlist!.items"
                :key="item.id"
                :value="position"
              >
                {{ position + 1 }}. {{ item.song?.title || 'Lied nicht verfügbar' }}
              </option>
            </select>
            <NcButton
              :disabled="loading"
              aria-label="Lied neu laden"
              @click="showSong(index)"
            >
              Neu laden
            </NcButton>
          </div>
        </footer>
      </div>
    </dialog>
  </Teleport>
</template>
