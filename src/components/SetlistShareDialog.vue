<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcButton from '@nextcloud/vue/components/NcButton'
import { LibraryApiError } from '../services/libraryApi'
import { createShare, listShares, revokeShare, type SetlistShare } from '../services/shareApi'
const props = defineProps<{ setlistId: number }>()
const emit = defineEmits<{ close: [] }>()
const shares = ref<SetlistShare[]>([])
const permission = ref<'read' | 'edit'>('read')
const days = ref(30)
const canEdit = ref(false)
const canCreate = ref(false)
const maxDays = ref(0)
const ready = ref(false)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const created = ref<{ id: number; url: string }>()
const linkField = ref<HTMLInputElement>()
const request = new AbortController()
const localOnly = computed(() => {
  try { return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(created.value?.url ?? '').hostname) } catch { return false }
})
function failure(cause: unknown): string {
  if (cause instanceof LibraryApiError && cause.status === 403) return 'Teilen ist nicht erlaubt. Prüfe die Freigaberechte und die Nextcloud-Vorgaben für öffentliche Links, insbesondere eine Passwortpflicht.'
  if (cause instanceof LibraryApiError && cause.status === 404) return 'Die Setliste ist nicht mehr verfügbar.'
  return 'Der Link konnte nicht verwaltet werden. Bitte versuche es erneut.'
}
async function load(): Promise<void> {
  busy.value = true; error.value = ''
  try {
    const result = await listShares(props.setlistId, request.signal)
    shares.value = result.shares; canEdit.value = result.canEdit; canCreate.value = result.canCreate; maxDays.value = result.maxDays; ready.value = true
    if (!result.canCreate) error.value = failure(new LibraryApiError(403))
  } catch (cause) { if (!request.signal.aborted) error.value = failure(cause) }
  finally { busy.value = false }
}
async function create(): Promise<void> {
  if (busy.value || !ready.value || !canCreate.value || permission.value === 'edit' && !canEdit.value) return
  busy.value = true; error.value = ''; notice.value = ''; created.value = undefined
  try {
    const result = await createShare(props.setlistId, permission.value, days.value)
    shares.value.unshift(result.share); created.value = { id: result.share.id, url: result.url }
    notice.value = 'Link erstellt. Kopiere ihn jetzt; er wird später nicht erneut angezeigt.'
  } catch (cause) { error.value = failure(cause) }
  finally { busy.value = false }
}
async function revoke(id: number): Promise<void> {
  if (busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    await revokeShare(props.setlistId, id)
    shares.value = shares.value.filter(share => share.id !== id)
    if (created.value?.id === id) created.value = undefined
    notice.value = 'Link widerrufen. Er erlaubt keine weiteren Zugriffe.'
  } catch (cause) { error.value = failure(cause) }
  finally { busy.value = false }
}
async function copy(): Promise<void> {
  if (!created.value) return
  try { await navigator.clipboard.writeText(created.value.url); notice.value = 'Link kopiert.' }
  catch { linkField.value?.focus(); linkField.value?.select(); notice.value = 'Kopiere den markierten Link über die Kopierfunktion deines Geräts.' }
}
function expiry(share: SetlistShare): string {
  return share.expiresAt ? `Gültig bis ${new Date(share.expiresAt * 1000).toLocaleString()}` : 'Ohne Ablaufdatum'
}
onMounted(load)
onBeforeUnmount(() => request.abort())
</script>
<template>
  <NcDialog
    name="Setliste teilen"
    :close-on-click-outside="false"
    @closing="emit('close')"
  >
    <div class="songbook-share-dialog">
      <p>Jeder mit dem Link kann diese Setliste und ihre enthaltenen Lieder ohne Anmeldung öffnen. Ein Bearbeitungslink erlaubt zusätzlich die Liedauswahl aus der zugehörigen Bibliothek und das Hinzufügen zur Setliste.</p>
      <p
        v-if="error"
        class="songbook-error"
        role="alert"
      >
        {{ error }}
      </p>
      <p role="status">
        {{ notice }}
      </p>
      <label
        class="songbook-field"
        for="songbook-share-permission"
      >Berechtigung
        <select
          id="songbook-share-permission"
          v-model="permission"
          :disabled="busy || !ready || !canCreate"
        >
          <option value="read">Ansehen – für Tablet und Auftritt</option>
          <option
            value="edit"
            :disabled="!canEdit"
          >Bearbeiten – einschließlich Lieder hinzufügen</option>
        </select>
      </label>
      <label
        class="songbook-field"
        for="songbook-share-days"
      >Gültigkeit
        <select
          id="songbook-share-days"
          v-model.number="days"
          :disabled="busy || !ready || !canCreate"
        >
          <option :value="1">1 Tag</option><option :value="7">7 Tage</option><option :value="30">30 Tage</option><option :value="90">90 Tage</option><option :value="0">Ohne Ablaufdatum</option>
        </select>
      </label>
      <p
        v-if="maxDays"
        class="songbook-muted"
      >
        Nextcloud begrenzt Links auf höchstens {{ maxDays }} Tage.
      </p>
      <NcButton
        variant="primary"
        :disabled="busy || !ready || !canCreate"
        @click="create"
      >
        Link erstellen
      </NcButton>
      <div
        v-if="created"
        class="songbook-share-link"
      >
        <label
          class="songbook-field"
          for="songbook-share-link"
        >Freigabelink
          <input
            id="songbook-share-link"
            ref="linkField"
            :value="created.url"
            readonly
            @focus="linkField?.select()"
          >
        </label>
        <NcButton @click="copy">
          Link kopieren
        </NcButton>
        <p
          v-if="localOnly"
          class="songbook-muted"
        >
          Diese Adresse ist nur auf diesem Computer erreichbar. Auf dem Tablet brauchst du eine erreichbare Nextcloud-Serveradresse.
        </p>
      </div>
      <h3>Deine erstellten Links</h3>
      <p v-if="!shares.length && ready">
        Noch keine Links erstellt.
      </p>
      <ul class="songbook-share-list">
        <li
          v-for="share in shares"
          :key="share.id"
        >
          <span>Link {{ share.id }} · {{ share.permission === 'edit' ? 'Bearbeiten' : 'Ansehen' }}<br>{{ expiry(share) }}</span>
          <NcButton
            :disabled="busy"
            :aria-label="`Link ${share.id} widerrufen`"
            @click="revoke(share.id)"
          >
            Widerrufen
          </NcButton>
        </li>
      </ul>
      <NcButton
        v-if="!ready && !busy"
        @click="load"
      >
        Erneut versuchen
      </NcButton>
    </div>
    <template #actions>
      <NcButton @click="emit('close')">
        Schließen
      </NcButton>
    </template>
  </NcDialog>
</template>
