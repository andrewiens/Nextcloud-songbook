<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import { listSongs, type Song } from '../services/libraryApi'
import { listSharedSongs } from '../services/shareApi'
const props = defineProps<{ libraryId: number; publicToken?: string; disabled?: boolean; searchId: string }>()
const emit = defineEmits<{ add: [song: Song] }>()
const choices = ref<Song[]>([])
const search = ref('')
const input = ref<HTMLInputElement>()
const loading = ref(false)
const error = ref('')
let request: AbortController | undefined
const available = computed(() => choices.value.filter(song => `${song.title}\n${song.artist}\n${song.filename}`.toLocaleLowerCase().includes(search.value.toLocaleLowerCase())))
async function load(): Promise<void> {
  request?.abort()
  const pending = request = new AbortController()
  loading.value = true; error.value = ''; choices.value = []
  try {
    const result = props.publicToken ? await listSharedSongs(props.publicToken, pending.signal) : await listSongs(props.libraryId, '', 'title', pending.signal)
    if (!pending.signal.aborted) {
      choices.value = result.songs
      if (result.warnings.length) error.value = 'Einige Lieddateien konnten nicht gelesen werden.'
    }
  } catch { if (!pending.signal.aborted) error.value = 'Lieder konnten nicht geladen werden. Prüfe deine Verbindung und Berechtigung.' }
  finally { if (!pending.signal.aborted) loading.value = false }
}
defineExpose({ focus: () => input.value?.focus() })
onMounted(load)
onBeforeUnmount(() => request?.abort())
</script>
<template>
  <section
    class="songbook-song-picker"
    aria-label="Lieder hinzufügen"
  >
    <h3>Lieder hinzufügen</h3>
    <label
      class="songbook-field"
      :for="searchId"
    >Lied suchen
      <input
        :id="searchId"
        ref="input"
        v-model="search"
        type="search"
        maxlength="200"
      >
    </label>
    <p
      v-if="loading"
      role="status"
    >
      Lieder werden geladen …
    </p>
    <p
      v-if="error"
      class="songbook-error"
      role="alert"
    >
      {{ error }}
    </p>
    <NcButton
      :disabled="loading || disabled"
      @click="load"
    >
      Liedauswahl neu laden
    </NcButton>
    <p v-if="!available.length && !loading && !error">
      Keine passenden Lieder gefunden.
    </p>
    <ul class="songbook-songs songbook-setlist-choices">
      <li
        v-for="song in available"
        :key="song.id"
      >
        <button
          class="songbook-song"
          :disabled="disabled"
          :aria-label="`${song.title} hinzufügen`"
          @click="emit('add', song)"
        >
          <strong>＋ {{ song.title }}</strong><span>{{ [song.artist, song.key].filter(Boolean).join(' · ') }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>
