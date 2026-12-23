<script setup lang="ts">
// A figure of the notes in the slides' colours, with its number: <NoteFig id="fig-pstar" />.
// The address comes from provideNotes (../notes.mjs); the caption stays in the notes.
import { computed, inject } from 'vue'
import { NOTES } from '../notes.mjs'
const props = defineProps<{ id: string }>()
const notes = inject<any>(NOTES, null)
const src = computed(() => notes?.figures[props.id])
const number = computed(() => notes?.labels[props.id]?.number)
</script>
<template>
  <figure v-if="src && number" class="nf"><img :src="src" :alt="`Figure ${number}`" /><figcaption>Figure {{ number }} of the notes</figcaption></figure>
  <div v-else class="missing">{{ notes ? `No figure "${id}" in the notes` : 'No notes: call provideNotes in setup/main.ts' }}</div>
</template>
<style scoped>.nf { margin: 0; } .nf img { width: 100%; display: block; } figcaption { font-size: var(--type-note); color: var(--fg-2); text-align: right; } .missing { color: var(--warn); }</style>
