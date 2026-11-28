<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import Setlists from './Setlists.vue'
import DraftGuard from './DraftGuard.vue'
import { protectDraft } from '../state/editor'
defineProps<{ token: string }>()
onMounted(() => window.addEventListener('beforeunload', protectDraft))
onBeforeUnmount(() => window.removeEventListener('beforeunload', protectDraft))
</script>
<template>
  <main class="songbook-public-page">
    <h1>Geteilte Setliste</h1>
    <DraftGuard />
    <Setlists :public-token="token" />
  </main>
</template>
