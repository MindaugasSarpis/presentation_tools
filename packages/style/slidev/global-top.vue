<!-- Drawn on every slide of a deck with this theme; a deck needs no copy of this file.
     - `where: P2 · 3` in the headmatter of a slide: the topic and section, in the band above the title, where no title,
       figure or caption reaches it.
     - `look: <name>` in the deck's headmatter: the class <name> on <html>. The rules of the look (looks/<name>.css) all
       start with it, so a deck without a look is drawn in the base look.
     - The text fit of each slide (fit.ts) and the lecture's axis at the foot of a plain slide (axis.ts): for the look
       course-2027, or with `fit: true` and `axis: true` in the headmatter.
     - The superscripts of Space Grotesk and Space Mono in their own design (styles/superscripts/): for the look
       course-2027 (its Mermaid labels are Space Grotesk), or with `superscripts: true`; `superscripts: false` leaves
       them out. Without them the base look draws ⁰ ⁴–⁹ ⁺ ⁻ ⁿ from the signs (styles/signs/), as before. -->
<script setup>
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import { useSlideContext } from '@slidev/client'
import { startFit, fitAll } from './fit'
import { useLectureAxis } from './axis'

const { $slidev } = useSlideContext()
const configs = $slidev?.configs ?? {}
const look = String(configs.look ?? '').trim()
if (look) document.documentElement.classList.add(look)
const fitOn = look === 'course-2027' || configs.fit === true
const axisOn = look === 'course-2027' || configs.axis === true
// loaded after the signs (styles/index.ts), so in these code points the two faces draw their own exponents
if (configs.superscripts ?? look === 'course-2027') import('./styles/superscripts/superscripts.css')

// The lecture's axis: the slides from first to last, a tick where each part begins, the part being taught in the accent up
// to the slide that is shown. Not on the cover, a section slide (it draws the axis with the parts' names), the quote or a
// video.
const { total, parts, at } = useLectureAxis()
const page = computed(() => $slidev?.nav?.currentPage ?? 1)
const AX = { x0: 52, x1: 928, y: 541 }
const axX = (no) => AX.x0 + (AX.x1 - AX.x0) * at(no)
const axis = computed(() => {
  if (!axisOn || total.value < 2) return null
  const part = [...parts.value].reverse().find((s) => s.from <= page.value) ?? null
  const minor = total.value <= 160
    ? Array.from({ length: total.value }, (_, i) => axX(i + 1)).map((x) => `M${x.toFixed(1)} ${AX.y}v-3`).join('')
    : ''
  const major = parts.value.map((s) => `M${axX(s.from).toFixed(1)} ${AX.y}v-7`).join('')
  return { minor, major, from: axX(part ? part.from : 1), now: axX(page.value) }
})
const ownLayout = computed(() => {
  const layout = $slidev?.nav?.currentSlideRoute?.meta?.slide?.frontmatter?.layout
  return layout != null && layout !== 'default'
})
const where = computed(() => $slidev?.nav?.currentSlideRoute?.meta?.slide?.frontmatter?.where)
const video = ref(false)
const plainSlide = computed(() => !ownLayout.value && !video.value)
function readSlide() {
  if (!axisOn) return
  const pg = document.querySelector(`#slideshow .slidev-page[data-slidev-no="${page.value}"]`)
  video.value = !!pg?.querySelector('.video-player, video')
}
if (fitOn || axisOn) {
  // a slide is fitted as it is shown
  const shown = () => nextTick(() => { readSlide(); if (fitOn) fitAll(); requestAnimationFrame(readSlide) })
  watch(page, shown, { flush: 'post' })
  onMounted(() => { if (fitOn) startFit(); shown() })
}
</script>

<template>
  <svg v-if="axis && plainSlide" class="lecture-axis" viewBox="0 0 980 552" aria-hidden="true">
    <path class="la-line" :d="`M${AX.x0} ${AX.y}H${AX.x1}`" />
    <path class="la-minor" :d="axis.minor" />
    <path class="la-major" :d="axis.major" />
    <path class="la-part" :d="`M${axis.from.toFixed(1)} ${AX.y}H${axis.now.toFixed(1)}`" />
    <circle class="la-now" :cx="axis.now" :cy="AX.y" r="3.6" />
  </svg>
  <div v-if="where" class="where">{{ where }}</div>
</template>

<style scoped>
.where { position: absolute; right: 3.5rem; top: .7rem; font-size: 1rem; line-height: 1.2; letter-spacing: .04em; color: var(--dim); }

/* The lecture's axis: drawn in slide pixels, under everything that can be pressed. */
.lecture-axis {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 5;
  pointer-events: none;
}
.la-line { fill: none; stroke: var(--hair-strong); stroke-width: 1; }
.la-minor { fill: none; stroke: var(--hair-strong); stroke-width: 1; }
.la-major { fill: none; stroke: var(--dim); stroke-width: 1.4; }
.la-part { fill: none; stroke: var(--accent); stroke-width: 2; }
.la-now { fill: var(--accent); stroke: var(--bg); stroke-width: 1.5; }
</style>
