<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import SongSheet from './SongSheet.vue'
import type { Transposition } from '../chordpro/transpose'
import SetlistSongPicker from './SetlistSongPicker.vue'
import PerformanceView from './PerformanceView.vue'
import SetlistShareDialog from './SetlistShareDialog.vue'
import { openSharedSetlist, openSharedSong, saveSharedSetlist } from '../services/shareApi'
import { LibraryApiError, openSong, type Library, type Song, type SongContent } from '../services/libraryApi'
import { createSetlist, deleteSetlist, listSetlists, openSetlist, saveSetlist, type ItemInput, type Setlist, type SetlistSummary } from '../services/setlistApi'
import { mayLeaveEditor, savingSong, unsavedChanges } from '../state/editor'
import { useSetlistDrag } from '../composables/useSetlistDrag'

interface DraftItem extends ItemInput { clientKey: number; song: Song | null }
const props = defineProps<{ library?: Library; publicToken?: string }>()
const lists = ref<SetlistSummary[]>([])
const canCreate = ref(false)
const selected = ref<Setlist>()
const name = ref('')
const newName = ref('')
const items = ref<DraftItem[]>([])
const baseline = ref('')
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const confirmDelete = ref(false)
const performing = ref(false)
const sharing = ref(false)
const sorting = ref(false)
const editingKey = ref<number>()
const picker = ref<InstanceType<typeof SetlistSongPicker>>()
const pickerPanel = ref<HTMLElement>()
const activeKey = ref<number>()
const preview = ref<SongContent>()
const transpositions = ref<Record<number, Transposition>>({})
const previewPanel = ref<HTMLElement>()
const previewLoading = ref(false)
const previewError = ref('')
let sequence = 0
const itemList = ref<HTMLOListElement>()
let request: AbortController | undefined
let previewRequest: AbortController | undefined
const inputItems = computed(() => items.value.map(({ id, songId, notes }) => ({ ...(id === undefined ? {} : { id }), songId, notes })))
const serialized = computed(() => JSON.stringify({ name: name.value, items: inputItems.value }))
const dirty = computed(() => selected.value !== undefined && serialized.value !== baseline.value)
const editable = computed(() => Boolean(selected.value?.canEdit) && !busy.value && !loading.value)
const activeIndex = computed(() => items.value.findIndex(item => item.clientKey === activeKey.value))
const activeItem = computed(() => items.value[activeIndex.value])
const { drag, startDrag, dragOver, finishDrag, cancelDrag } = useSetlistDrag(
  () => itemList.value,
  () => sorting.value && editable.value && items.value.length > 1,
  (from, to) => move(items.value.findIndex(item => item.clientKey === from), items.value.findIndex(item => item.clientKey === to)),
)
watch(dirty, value => { unsavedChanges.value = value; if (value && notice.value === 'Setliste gespeichert.') notice.value = '' }, { flush: 'sync' })
watch(busy, value => { savingSong.value = value }, { flush: 'sync' })

function failure(cause: unknown): string {
  const status = cause instanceof LibraryApiError ? cause.status : 0
  if (status === 409) return 'Die Setliste wurde inzwischen geändert. Dein Entwurf bleibt erhalten. Lade den aktuellen Stand, bevor du weiter speicherst.'
  if (status === 403 || status === 404) return 'Setliste, Lied oder Berechtigung nicht mehr verfügbar. Dein Entwurf bleibt erhalten.'
  if (status === 400 || status === 413) return 'Bitte prüfe Name und Einträge: maximal 100 Zeichen im Namen, 200 Lieder und 1000 Zeichen je Notiz.'
  return 'Die Anfrage ist fehlgeschlagen. Bitte prüfe deine Verbindung und versuche es erneut.'
}
function stopPreview(): void {
  previewRequest?.abort(); activeKey.value = undefined; preview.value = undefined; previewError.value = ''; previewLoading.value = false
}
function startPerformance(): void {
  if (busy.value || dirty.value || !selected.value || !items.value.length) return
  performing.value = true
}
function accept(setlist: Setlist): void {
  stopPreview()
  sorting.value = false; editingKey.value = undefined; cancelDrag()
  selected.value = setlist; name.value = setlist.name
  items.value = setlist.items.map(item => ({ id: item.id, songId: item.songId, notes: item.notes, song: item.song, clientKey: ++sequence }))
  baseline.value = serialized.value
  unsavedChanges.value = false
}
async function loadLists(): Promise<void> {
  if (props.publicToken) { await open(0); return }
  if (!props.library) return
  if (!await mayLeaveEditor()) return
  request?.abort(); stopPreview()
  const current = request = new AbortController()
  selected.value = undefined; loading.value = true; error.value = ''; notice.value = ''; lists.value = []; canCreate.value = false
  try {
    const result = await listSetlists(props.library.id, current.signal)
    if (!current.signal.aborted) { lists.value = result.setlists; canCreate.value = result.canEdit }
  } catch (cause) { if (!current.signal.aborted) error.value = failure(cause) }
  finally { if (!current.signal.aborted) loading.value = false }
}
async function focusPicker(): Promise<void> {
  await nextTick()
  pickerPanel.value?.scrollIntoView?.({ block: 'start' })
  picker.value?.focus()
}
async function open(id: number): Promise<void> {
  if (!await mayLeaveEditor()) return
  request?.abort(); stopPreview()
  const current = request = new AbortController()
  loading.value = true; error.value = ''; notice.value = ''; selected.value = undefined
  try {
    const result = props.publicToken ? await openSharedSetlist(props.publicToken, current.signal) : await openSetlist(id, current.signal)
    if (current.signal.aborted) return
    accept(result)
  } catch (cause) { if (!current.signal.aborted) error.value = failure(cause) }
  finally { if (!current.signal.aborted) loading.value = false }
}
async function create(): Promise<void> {
  if (!props.library || props.publicToken || busy.value || !newName.value.trim()) return
  busy.value = true; error.value = ''
  try { accept(await createSetlist(props.library.id, newName.value)); newName.value = '' }
  catch (cause) { error.value = failure(cause) }
  finally { busy.value = false }
}
async function save(): Promise<void> {
  if (!selected.value || !editable.value || !dirty.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    accept(props.publicToken ? await saveSharedSetlist(props.publicToken, selected.value.revision, name.value, inputItems.value)
      : await saveSetlist(selected.value.id, selected.value.revision, name.value, inputItems.value))
    notice.value = 'Setliste gespeichert.'
  }
  catch (cause) { error.value = failure(cause) }
  finally { busy.value = false }
}
async function removeSetlist(): Promise<void> {
  if (props.publicToken || !selected.value || !editable.value) return
  busy.value = true; confirmDelete.value = false; error.value = ''
  try {
    await deleteSetlist(selected.value.id, selected.value.revision)
    selected.value = undefined; unsavedChanges.value = false; busy.value = false
    await loadLists(); notice.value = 'Setliste gelöscht. Die Lieddateien bleiben erhalten.'
  } catch (cause) { error.value = failure(cause) }
  finally { busy.value = false }
}
function add(song: Song): void {
  if (!editable.value || items.value.length >= 200) return
  items.value.push({ songId: song.id, notes: '', song, clientKey: ++sequence }); notice.value = 'Lied hinzugefügt. Bitte speichern.'
}
function toggleSorting(): void {
  if (!editable.value || (!sorting.value && items.value.length < 2)) return
  cancelDrag()
  sorting.value = !sorting.value
  if (sorting.value) editingKey.value = undefined
}
function toggleItemEditor(key: number): void {
  if (!editable.value) return
  editingKey.value = editingKey.value === key ? undefined : key
}
function move(from: number, to: number): void {
  if (!sorting.value || !editable.value || from < 0 || to < 0 || from >= items.value.length || to >= items.value.length || from === to) return
  const item = items.value.splice(from, 1)[0]!
  items.value.splice(to, 0, item); notice.value = `Eintrag auf Position ${to + 1} verschoben. Bitte speichern.`
}
function remove(index: number): void {
  if (!editable.value) return
  if (items.value[index]?.clientKey === activeKey.value) stopPreview()
  if (items.value[index]?.clientKey === editingKey.value) editingKey.value = undefined
  items.value.splice(index, 1)
}
async function showSong(index: number): Promise<void> {
  const item = items.value[index]
  if (!item) return
  previewRequest?.abort()
  const current = previewRequest = new AbortController()
  activeKey.value = item.clientKey; preview.value = undefined; previewError.value = ''; previewLoading.value = true
  await nextTick()
  if (current.signal.aborted) return
  previewPanel.value?.scrollIntoView?.({ block: 'start' })
  try {
    if (!item.song) { previewError.value = 'Dieses Lied ist nicht mehr verfügbar. Lade die Setliste neu, wenn die Datei wiederhergestellt wurde.'; return }
    if (props.publicToken && !selected.value?.items.some(saved => saved.songId === item.songId)) { previewError.value = 'Speichere die Setliste, um das hinzugefügte Lied zu öffnen.'; return }
    const song = props.publicToken ? await openSharedSong(props.publicToken, item.songId, current.signal) : await openSong(item.songId, current.signal)
    if (!current.signal.aborted) preview.value = song
  } catch { if (!current.signal.aborted) previewError.value = 'Das Lied kann momentan nicht geöffnet werden. Prüfe die Datei und deine Berechtigung.' }
  finally {
    if (!current.signal.aborted) {
      previewLoading.value = false
      await nextTick()
      if (!current.signal.aborted) previewPanel.value?.scrollIntoView?.({ block: 'start' })
    }
  }
}
onMounted(loadLists)
onBeforeUnmount(() => { request?.abort(); previewRequest?.abort(); unsavedChanges.value = false; savingSong.value = false })
</script>

<template>
  <section
    class="songbook-setlists"
    :aria-busy="loading || busy"
  >
    <p
      v-if="error"
      class="songbook-error"
      role="alert"
    >
      {{ error }}
    </p>
    <p
      class="songbook-muted"
      role="status"
    >
      {{ notice }}
    </p>
    <p v-if="loading">
      Setlisten werden geladen …
    </p>
    <template v-else-if="!selected">
      <form
        v-if="canCreate"
        class="songbook-toolbar"
        @submit.prevent="create"
      >
        <label
          class="songbook-field"
          for="setlist-new-name"
        >Neue Setliste
          <input
            id="setlist-new-name"
            v-model="newName"
            required
            maxlength="100"
            :disabled="busy"
            placeholder="Zum Beispiel: Probe am Freitag"
          >
        </label>
        <NcButton
          type="submit"
          variant="primary"
          :disabled="busy || !newName.trim()"
        >
          Setliste anlegen
        </NcButton>
      </form>
      <div class="songbook-toolbar">
        <NcButton
          :disabled="busy"
          @click="loadLists"
        >
          Setlisten neu laden
        </NcButton>
      </div>
      <p v-if="!publicToken && !lists.length && !error">
        Noch keine Setlisten in dieser Bibliothek.
      </p>
      <p
        v-if="!publicToken && !canCreate && !error"
        class="songbook-muted"
      >
        Du kannst die gemeinsamen Setlisten ansehen. Zum Bearbeiten benötigst du die Änderungsberechtigung für den Bibliotheksordner.
      </p>
      <ul class="songbook-songs">
        <li
          v-for="list in lists"
          :key="list.id"
        >
          <button
            class="songbook-song"
            :disabled="busy"
            @click="open(list.id)"
          >
            <strong>{{ list.name }}</strong><span>Setliste öffnen</span>
          </button>
        </li>
      </ul>
    </template>
    <template v-else>
      <p
        v-if="publicToken"
        class="songbook-muted"
      >
        {{ selected.canEdit ? 'Dieser Link erlaubt das Bearbeiten der Setliste und das Hinzufügen von Liedern aus ihrer Bibliothek.' : 'Dieser Link erlaubt das Ansehen der Setliste und den Auftrittsmodus.' }}
      </p>
      <div class="songbook-toolbar">
        <NcButton
          v-if="!publicToken && selected.canShare"
          :disabled="busy || dirty"
          @click="sharing = true"
        >
          Setliste teilen
        </NcButton>
        <NcButton
          :disabled="busy || dirty || !items.length"
          @click="startPerformance"
        >
          Auftritt starten
        </NcButton>
        <NcButton
          v-if="!publicToken"
          :disabled="busy"
          @click="loadLists"
        >
          Alle Setlisten
        </NcButton>
        <NcButton
          :disabled="busy"
          @click="open(selected.id)"
        >
          Aktuellen Stand laden
        </NcButton>
        <NcButton
          v-if="selected.canEdit"
          variant="primary"
          :disabled="!editable || !dirty || !name.trim()"
          @click="save"
        >
          Setliste speichern
        </NcButton>
        <NcButton
          v-if="selected.canEdit && !publicToken"
          :disabled="!editable"
          @click="confirmDelete = true"
        >
          Setliste löschen
        </NcButton>
      </div>
      <SetlistShareDialog
        v-if="sharing && !publicToken"
        :setlist-id="selected.id"
        @close="sharing = false"
      />
      <p
        v-if="dirty"
        class="songbook-muted"
      >
        Speichere deine Änderungen, bevor du den Auftrittsmodus startest.
      </p>
      <PerformanceView
        v-if="performing"
        :setlist-id="selected.id"
        :start-item-id="activeItem?.id"
        :public-token="publicToken"
        @updated="accept"
        @close="performing = false"
      />
      <label
        v-if="selected.canEdit"
        class="songbook-field songbook-setlist-name"
        for="setlist-name"
      >Name der Setliste
        <input
          id="setlist-name"
          v-model="name"
          maxlength="100"
          :disabled="!editable"
          required
        >
      </label>
      <h2 v-else>
        {{ name }}
      </h2>
      <p class="songbook-muted">
        {{ items.length }} / 200 Einträge · {{ dirty ? 'Ungespeicherte Änderungen' : selected.canEdit ? 'Gemeinsam bearbeitbar' : 'Leseansicht' }}
      </p>
      <div class="songbook-setlist-layout">
        <div>
          <div class="songbook-setlist-heading">
            <h3>Liedfolge</h3>
            <NcButton
              v-if="selected.canEdit"
              :disabled="!editable || (!sorting && items.length < 2)"
              :aria-pressed="sorting"
              aria-controls="setlist-items"
              @click="toggleSorting"
            >
              {{ sorting ? 'Reihenfolge fertig' : 'Reihenfolge bearbeiten' }}
            </NcButton>
          </div>
          <p
            v-if="!items.length"
            class="songbook-muted"
          >
            Diese Setliste ist noch leer.
          </p>
          <p
            v-else-if="sorting && selected.canEdit"
            class="songbook-muted"
          >
            Lieder am Griff an die gewünschte Position ziehen. Danach die Setliste speichern.
          </p>
          <ol
            id="setlist-items"
            ref="itemList"
            class="songbook-setlist-items"
          >
            <li
              v-for="(item, index) in items"
              :key="item.clientKey"
              class="songbook-setlist-item"
              :class="{ 'songbook-setlist-active': item.clientKey === activeKey, 'songbook-drop-target': drag?.moved && drag.target === item.clientKey, 'songbook-dragging': drag?.moved && drag.key === item.clientKey }"
              :data-setlist-key="item.clientKey"
            >
              <div class="songbook-setlist-row">
                <button
                  v-if="sorting && selected.canEdit"
                  class="songbook-drag"
                  :disabled="!editable"
                  :aria-label="`Position ${index + 1} ziehen`"
                  title="Zum Sortieren ziehen"
                  @pointerdown.prevent="startDrag($event, item.clientKey)"
                  @pointermove="dragOver"
                  @pointerup="finishDrag"
                  @pointercancel="cancelDrag"
                  @lostpointercapture="cancelDrag"
                  @keydown.esc.stop.prevent="cancelDrag"
                >
                  ⠿
                </button>
                <button
                  class="songbook-setlist-title"
                  :aria-pressed="item.clientKey === activeKey"
                  @click="showSong(index)"
                >
                  <span class="songbook-setlist-number">{{ index + 1 }}.</span>
                  <span class="songbook-setlist-song-info">
                    <strong>{{ item.song?.title || 'Lied nicht verfügbar' }}</strong>
                    <small v-if="item.song">{{ [item.song.artist, item.song.key].filter(Boolean).join(' · ') }}</small>
                    <span
                      v-if="item.notes"
                      class="songbook-setlist-note-preview"
                    >{{ item.notes }}</span>
                  </span>
                </button>
                <NcButton
                  v-if="selected.canEdit && !sorting"
                  class="songbook-setlist-item-toggle"
                  variant="tertiary"
                  :disabled="!editable"
                  :aria-label="`Position ${index + 1} bearbeiten`"
                  :aria-expanded="editingKey === item.clientKey"
                  :aria-controls="`setlist-item-editor-${item.clientKey}`"
                  title="Notiz bearbeiten oder Eintrag entfernen"
                  @click="toggleItemEditor(item.clientKey)"
                >
                  ⋯
                </NcButton>
              </div>
              <div
                v-if="selected.canEdit && editingKey === item.clientKey"
                :id="`setlist-item-editor-${item.clientKey}`"
                class="songbook-setlist-item-editor"
              >
                <label
                  class="songbook-field"
                  :for="`setlist-note-${item.clientKey}`"
                >Notiz zu Position {{ index + 1 }}
                  <textarea
                    :id="`setlist-note-${item.clientKey}`"
                    v-model="item.notes"
                    maxlength="1000"
                    rows="2"
                    :disabled="!editable"
                    placeholder="Zum Beispiel: Capo 2, direkter Übergang"
                  />
                </label>
                <NcButton
                  :disabled="!editable"
                  :aria-label="`Position ${index + 1} entfernen`"
                  @click="remove(index)"
                >
                  Entfernen
                </NcButton>
              </div>
            </li>
          </ol>
          <NcButton
            v-if="selected.canEdit"
            :disabled="!editable || items.length >= 200"
            @click="focusPicker"
          >
            + Lieder hinzufügen
          </NcButton>
        </div>
        <aside
          v-if="selected.canEdit"
          ref="pickerPanel"
          class="songbook-setlist-picker"
        >
          <SetlistSongPicker
            ref="picker"
            :key="selected.id"
            :library-id="selected.libraryId"
            :public-token="publicToken"
            :disabled="!editable || items.length >= 200"
            search-id="setlist-search"
            @add="add"
          />
        </aside>
      </div>
      <section
        v-if="activeItem"
        ref="previewPanel"
        class="songbook-preview"
        aria-label="Lied aus der Setliste"
      >
        <div class="songbook-toolbar">
          <NcButton
            :disabled="activeIndex === 0"
            @click="showSong(activeIndex - 1)"
          >
            Vorheriges Lied
          </NcButton>
          <strong>Position {{ activeIndex + 1 }} / {{ items.length }}</strong>
          <NcButton
            :disabled="activeIndex === items.length - 1"
            @click="showSong(activeIndex + 1)"
          >
            Nächstes Lied
          </NcButton>
          <NcButton @click="showSong(activeIndex)">
            Lied neu laden
          </NcButton>
          <NcButton
            v-if="selected.canEdit"
            :disabled="!editable || items.length >= 200"
            @click="focusPicker"
          >
            + Lieder hinzufügen
          </NcButton>
          <NcButton @click="stopPreview">
            Liedblatt schließen
          </NcButton>
        </div>
        <p
          v-if="activeItem.notes"
          class="songbook-setlist-note"
        >
          {{ activeItem.notes }}
        </p>
        <p
          v-if="previewLoading"
          role="status"
        >
          Lied wird geladen …
        </p>
        <p
          v-else-if="previewError"
          class="songbook-error"
          role="alert"
        >
          {{ previewError }}
        </p>
        <SongSheet
          v-else-if="preview"
          :song-id="preview.id"
          :transposition="transpositions[activeItem.clientKey]"
          :content="preview.content"
          :filename="preview.filename"
          @update:transposition="transpositions[activeItem.clientKey] = $event"
        />
      </section>
      <NcDialog
        v-if="confirmDelete"
        name="Setliste löschen?"
        :close-on-click-outside="false"
        @closing="confirmDelete = false"
      >
        <p>„{{ selected.name }}“ mit allen Einträgen und Notizen löschen? Die Lieddateien bleiben erhalten.</p>
        <template #actions>
          <NcButton @click="confirmDelete = false">
            Abbrechen
          </NcButton><NcButton
            variant="error"
            @click="removeSetlist"
          >
            Endgültig löschen
          </NcButton>
        </template>
      </NcDialog>
    </template>
  </section>
</template>
