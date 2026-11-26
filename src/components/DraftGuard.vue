<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup lang="ts">
import NcDialog from '@nextcloud/vue/components/NcDialog'
import NcButton from '@nextcloud/vue/components/NcButton'
import { leaveRequested, resolveLeave } from '../state/editor'
</script>
<template>
  <NcDialog
    v-if="leaveRequested"
    name="Ungespeicherte Änderungen"
    :close-on-click-outside="false"
    @closing="resolveLeave(false)"
  >
    <p>Dein Entwurf wurde noch nicht gespeichert. Möchtest du ihn verwerfen und fortfahren?</p>
    <template #actions>
      <NcButton
        variant="primary"
        @click="resolveLeave(false)"
      >
        Weiter bearbeiten
      </NcButton>
      <NcButton @click="resolveLeave(true)">
        Änderungen verwerfen
      </NcButton>
    </template>
  </NcDialog>
</template>
