<script setup lang="ts">
// An equation of the notes with its number: <NoteEq id="eq-pstar" />. TeX and number come from provideNotes
// (../notes.mjs), so a slide cannot differ from the notes. An unknown id, or TeX that KaTeX cannot read, shows in
// the warning colour. A full stop or comma that ends the equation in the notes is left out.
// size: xl the result of the slide, key the framed one (room for the frame), lg (default), md a step before it,
// sm a long step, xs one that is wider still (it may use the margin of the slide). wide: the equation in the middle of the space left of its number.
import { computed, inject } from 'vue'
import katex from 'katex'
import 'katex/dist/katex.min.css' // Slidev loads it only for a deck with $...$ in its text
import { NOTES, withoutStop } from '../notes.mjs'
const props = withDefaults(defineProps<{ id: string; size?: 'xl' | 'key' | 'lg' | 'md' | 'sm' | 'xs'; wide?: boolean }>(), { size: 'lg' })
const notes = inject<any>(NOTES, null)
const eq = computed(() => notes?.labels[props.id])
const drawn = computed(() => {
  if (!notes) return { error: 'No notes: call provideNotes in setup/main.ts' }
  if (!eq.value?.tex) return { error: `No equation "${props.id}" in the notes` }
  try { return { html: katex.renderToString(withoutStop(eq.value.tex), { displayMode: true, throwOnError: true, macros: { ...notes.macros } }) } }
  catch (e: any) { return { error: `Equation "${props.id}": ${e.message}` } }
})
</script>
<template>
  <div v-if="drawn.html" class="note-eq" :class="[size, { wide }]"><div v-html="drawn.html" /><span class="num"><template v-if="eq.number">({{ eq.number }})</template></span></div>
  <div v-else class="missing">{{ drawn.error }}</div>
</template>
<style scoped>
/* the number stands at the right edge and does not push the equation off the middle */
.note-eq { position: relative; padding: 0 4.6rem; }
.note-eq :deep(.katex-display) { margin: 0; overflow: visible; }
.xl { font-size: var(--eq-xl); } .key { font-size: var(--eq-key); padding: 0 5rem 0 0; } .lg { font-size: var(--eq-lg); } .md { font-size: var(--eq-md); } .sm { font-size: var(--eq-sm); }
.xs { font-size: var(--eq-xs); margin: 0 -2.2rem; }
.wide { padding: 0 5.4rem 0 0; }
.num { position: absolute; right: 0; top: 50%; transform: translateY(-50%); color: var(--accent); font-size: var(--eq-number); font-variant-numeric: tabular-nums; white-space: nowrap; }
.missing { color: var(--warn); }
</style>
