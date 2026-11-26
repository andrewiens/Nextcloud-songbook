<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup lang="ts">
import { computed } from 'vue'
import { parseChordPro } from '../chordpro/parse'
const props = defineProps<{ content: string; filename?: string }>()
const sheet = computed(() => parseChordPro(props.content, props.filename || 'Neues Lied'))
const details = computed(() => ['key', 'capo', 'time', 'tempo'].filter(key => sheet.value.metadata[key]?.some(value => value.trim())).map(key => `${({ key: 'Tonart', capo: 'Capo', time: 'Takt', tempo: 'Tempo' } as Record<string, string>)[key]}: ${sheet.value.metadata[key]!.filter(Boolean).join(', ')}`).join(' · '))
</script>
<template>
  <article
    class="songbook-sheet"
    aria-label="Liedblatt"
  >
    <header>
      <h2>{{ sheet.title }}</h2>
      <p
        v-for="(subtitle, index) in sheet.metadata.subtitle"
        :key="index"
      >
        {{ subtitle }}
      </p>
      <p v-if="sheet.metadata.artist">
        {{ sheet.metadata.artist.join(', ') }}
      </p>
      <p class="songbook-sheet-details">
        {{ details }}
      </p>
    </header>
    <template
      v-for="line in sheet.lines"
      :key="line.number"
    >
      <div
        v-if="line.kind === 'blank'"
        class="songbook-sheet-blank"
        aria-hidden="true"
      />
      <h3
        v-else-if="line.kind === 'section' || line.kind === 'comment'"
        class="songbook-sheet-section"
      >
        {{ line.text }}
      </h3>
      <pre
        v-else-if="line.kind === 'literal'"
        class="songbook-sheet-literal"
      >{{ line.text }}</pre>
      <div
        v-else
        class="songbook-sheet-line"
        :class="{ 'songbook-sheet-chorus': line.chorus, 'songbook-sheet-instrumental': line.kind === 'instrumental' }"
        :data-line="line.number"
      >
        <span
          v-for="(word, wi) in line.words"
          :key="wi"
          class="songbook-sheet-word"
        ><span
          v-for="(part, pi) in word.parts"
          :key="pi"
          class="songbook-sheet-part"
          :data-offset="part.offset"
        ><span class="songbook-sheet-chord">{{ part.chord || '\u00a0' }}</span><span class="songbook-sheet-lyric">{{ part.text }}</span></span></span>
      </div>
    </template>
    <footer class="songbook-sheet-footer">
      <p
        v-for="(value, index) in sheet.metadata.copyright"
        :key="`copyright-${index}`"
      >
        {{ value }}
      </p>
      <p v-if="sheet.metadata.ccli">
        CCLI: {{ sheet.metadata.ccli.join(', ') }}
      </p>
      <p v-if="sheet.metadata.ccli_license">
        CCLI-Lizenz: {{ sheet.metadata.ccli_license.join(', ') }}
      </p>
      <p
        v-for="(value, index) in sheet.metadata.footer"
        :key="`footer-${index}`"
      >
        {{ value }}
      </p>
    </footer>
  </article>
</template>
