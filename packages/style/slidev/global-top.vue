<!-- Drawn on every slide of a deck with this theme; a deck needs no copy of this file.
     - `where: P2 · 3` in the headmatter of a slide: the topic and section, in the band above the title, where no title,
       figure or caption reaches it.
     - `look: <name>` in the deck's headmatter (looks/<name>.json, ../look/): the class of its rules on <html>. The rules
       (looks/<css>.css) all start with it, so a deck without a look is drawn in the base look. A look with rules of its own
       (looks/<name>.css) has the class look-<name> as well.
     - The text fit of each slide (fit.ts): with the rules course-2027, or with `fit: true` in the headmatter.
     - The superscripts of Space Grotesk and Space Mono in their own design (styles/superscripts/): with the rules
       course-2027 (their Mermaid labels are Space Grotesk), or with `superscripts: true`; `superscripts: false` leaves
       them out. Without them the base look draws ⁰ ⁴–⁹ ⁺ ⁻ ⁿ from the signs (styles/signs/), as before. -->
<script setup>
import { computed, onMounted, watch, nextTick } from 'vue'
import { useSlideContext } from '@slidev/client'
import { startFit, fitAll } from './fit'
import { css as rules, classes } from '../look/colours.js'

const { $slidev } = useSlideContext()
const configs = $slidev?.configs ?? {}
document.documentElement.classList.add(...classes)
const fitOn = rules === 'course-2027' || configs.fit === true
// loaded after the signs (styles/index.ts), so in these code points the two faces draw their own exponents
if (configs.superscripts ?? rules === 'course-2027') import('./styles/superscripts/superscripts.css')

const page = computed(() => $slidev?.nav?.currentPage ?? 1)
const where = computed(() => $slidev?.nav?.currentSlideRoute?.meta?.slide?.frontmatter?.where)
if (fitOn) {
  // a slide is fitted as it is shown
  watch(page, () => nextTick(fitAll), { flush: 'post' })
  onMounted(() => { startFit(); nextTick(fitAll) })
}
</script>

<template>
  <div v-if="where" class="where">{{ where }}</div>
</template>

<style scoped>
.where { position: absolute; right: 3.5rem; top: .7rem; font-size: 1rem; line-height: 1.2; letter-spacing: .04em; color: var(--dim); }
</style>
