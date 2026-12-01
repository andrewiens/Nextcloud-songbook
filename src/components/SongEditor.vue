<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import SongSheet from './SongSheet.vue'
import { parseChordPro } from '../chordpro/parse'
import { downloadSource, editorText, sourceText } from '../chordpro/source'
import { createSong, exportSong, openSong, saveSong, LibraryApiError, type SongContent } from '../services/libraryApi'
import { MAX_SONG_BYTES } from '../services/chordProImport'
import { mayLeaveEditor, savingSong, unsavedChanges } from '../state/editor'

const props = defineProps<{ song?: SongContent; libraryId: number; initialEditing?: boolean; previewOnly?: boolean }>()
const emit = defineEmits<{ close: []; saved: [song: SongContent]; edit: [] }>()
const saved = ref(props.song)
const original = ref(props.song?.content ?? '{title: Neues Lied}\n{artist: }\n{key: }\n\n{comment: Strophe 1}\n')
const draft = ref(editorText(original.value))
const filename = ref(props.song?.filename ?? 'Neues Lied.cho')
const editing = ref(!props.previewOnly && (!props.song || (props.initialEditing === true && props.song.canEdit)))
const error = ref('')
const notice = ref('')
const conflict = ref(false)
const pending = ref(false)
const dirty = computed(() => draft.value !== editorText(original.value) || !saved.value)
const content = computed(() => sourceText(original.value, draft.value))
const diagnostics = computed(() => parseChordPro(content.value).diagnostics)
watch(dirty, value => { unsavedChanges.value = value }, { immediate: true })
onBeforeUnmount(() => { unsavedChanges.value = false })
function startEditing(): void {
  if (!saved.value?.canEdit || pending.value) return
  if (props.previewOnly) emit('edit')
  else editing.value = true
}
function accept(song: SongContent): void {
  saved.value = song; original.value = song.content; draft.value = editorText(song.content); filename.value = song.filename
  conflict.value = false; emit('saved', song)
}
async function close(): Promise<void> { if (!pending.value && await mayLeaveEditor()) emit('close') }
async function cancel(): Promise<void> {
  if (!pending.value && await mayLeaveEditor()) {
    if (!saved.value) { emit('close'); return }
    draft.value = editorText(original.value); editing.value = false; error.value = ''; conflict.value = false
  }
}
async function save(): Promise<void> {
  if (pending.value || !dirty.value || (saved.value && !saved.value.canEdit)) return
  error.value = ''; notice.value = ''
  if (!content.value || content.value.includes('\0') || new TextEncoder().encode(content.value).byteLength > MAX_SONG_BYTES) {
    error.value = 'Der Quelltext muss nicht-leer sein und darf höchstens 256 KiB groß sein. Nullzeichen sind nicht erlaubt.'; return
  }
  pending.value = true; savingSong.value = true
  try {
    const result = saved.value ? await saveSong(saved.value.id, content.value, saved.value.revision)
      : await createSong(props.libraryId, filename.value, content.value)
    accept(result); notice.value = 'Änderungen gespeichert.'
  } catch (cause) {
    const status = cause instanceof LibraryApiError ? cause.status : 0
    conflict.value = status === 409 && !!saved.value
    error.value = status === 409 ? saved.value
      ? 'Die Datei wurde inzwischen geändert oder ist gesperrt. Dein Entwurf bleibt erhalten. Lade ihn vor dem Neuladen bei Bedarf herunter.'
      : 'Dieser Dateiname ist bereits vergeben oder der Ordner ist gesperrt. Wähle einen anderen Namen oder versuche es erneut.'
      : [403, 404].includes(status) ? 'Der Zugriff auf die Datei ist nicht mehr möglich. Dein Entwurf bleibt erhalten und kann heruntergeladen werden.'
        : [400, 422].includes(status) ? 'Prüfe Quelltext und Dateinamen (.cho, .pro oder .chordpro; keine Verzeichnisse).'
          : status === 507 ? 'Speicherfehler. Lade deinen Entwurf herunter und prüfe den Speicherplatz sowie die Datei in Nextcloud.'
            : 'Speichern fehlgeschlagen. Dein Entwurf bleibt erhalten. Prüfe die Verbindung und versuche es erneut.'
  } finally { pending.value = false; savingSong.value = false }
}
async function reload(): Promise<void> {
  if (!saved.value || pending.value || !await mayLeaveEditor()) return
  pending.value = true
  try { accept(await openSong(saved.value.id)); error.value = ''; notice.value = 'Aktueller Stand geladen.' }
  catch { error.value = 'Neuladen fehlgeschlagen. Dein Entwurf bleibt erhalten.' }
  finally { pending.value = false }
}
async function downloadOriginal(): Promise<void> {
  if (!saved.value || pending.value) return
  pending.value = true
  try { const result = await exportSong(saved.value.id); downloadSource(result.filename, result.content) }
  catch { error.value = 'Die Originaldatei konnte nicht geladen werden. Prüfe Verbindung und Zugriffsrechte.' }
  finally { pending.value = false }
}
</script>
<template>
  <section
    class="songbook-editor"
    aria-label="Lied anzeigen"
  >
    <div class="songbook-toolbar">
      <NcButton
        v-if="!previewOnly"
        :disabled="pending"
        @click="close"
      >
        Zur Bibliothek
      </NcButton>
      <NcButton
        v-if="!editing && saved?.canEdit"
        :disabled="pending"
        @click="startEditing"
      >
        Quelltext bearbeiten
      </NcButton>
      <NcButton
        v-if="editing"
        variant="primary"
        :disabled="pending || !dirty"
        @click="save"
      >
        {{ pending ? 'Bitte warten …' : 'Speichern' }}
      </NcButton>
      <NcButton
        v-if="editing"
        :disabled="pending"
        @click="cancel"
      >
        Bearbeiten beenden
      </NcButton>
      <NcButton
        v-if="saved"
        :disabled="pending"
        @click="downloadOriginal"
      >
        Original exportieren
      </NcButton>
      <NcButton
        v-if="editing"
        @click="downloadSource(filename || 'Entwurf.cho', content)"
      >
        Entwurf herunterladen
      </NcButton>
    </div>
    <p class="songbook-muted">
      {{ filename }} <span v-if="dirty">· Ungespeicherte Änderungen</span><span v-else-if="!saved?.canEdit">· Nur lesen</span>
    </p>
    <p
      v-if="notice"
      role="status"
    >
      {{ notice }}
    </p>
    <div
      v-if="error"
      class="songbook-error"
      role="alert"
    >
      <p>{{ error }}</p>
      <NcButton
        v-if="conflict"
        :disabled="pending"
        @click="reload"
      >
        Aktuellen Stand laden
      </NcButton>
    </div>
    <label
      v-if="!saved"
      class="songbook-field"
      for="songbook-filename"
    >Dateiname
      <input
        id="songbook-filename"
        v-model="filename"
        :disabled="pending"
        maxlength="255"
      >
    </label>
    <div :class="{ 'songbook-editor-columns': editing }">
      <section
        v-if="editing"
        class="songbook-editor-source"
        aria-label="Quelltext bearbeiten"
      >
        <label for="songbook-draft">ChordPro-Quelltext</label>
        <p
          id="songbook-editor-help"
          class="songbook-muted"
        >
          Setze [G] direkt vor die Silbe oder das Wort, über dem der Akkord stehen soll.
        </p>
        <textarea
          id="songbook-draft"
          v-model="draft"
          :disabled="pending"
          spellcheck="false"
          autocapitalize="off"
          autocomplete="off"
          aria-describedby="songbook-editor-help"
        />
        <ul
          v-if="diagnostics.length"
          class="songbook-warnings"
          aria-label="Hinweise zum Quelltext"
        >
          <li
            v-for="(item, index) in diagnostics"
            :key="index"
          >
            Zeile {{ item.line }}: {{ item.message }}
          </li>
        </ul>
      </section>
      <section
        class="songbook-preview"
        aria-label="Live-Vorschau"
      >
        <SongSheet
          :song-id="saved?.id"
          :content="content"
          :filename="filename"
        />
      </section>
    </div>
  </section>
</template>
