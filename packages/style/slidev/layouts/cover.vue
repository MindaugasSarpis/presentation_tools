<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useSlideContext } from '@slidev/client'

// The cover, on the deck's first slide drawn from the headmatter:
//   title         the large line
//   speaker       first small line, in the accent (`presenter` is a setting of Slidev itself: the presenter view)
//   course        second small line; courseHome (an address) makes it a link
//   aims          a list, written as words under the title
//   status        top right; sectionLabel: bottom right
// Without `speaker` and `course`, and on every later slide with this layout, the slide's own markdown is shown
// (# speaker, # course, ## title, ##### aims).
const { $slidev, $page } = useSlideContext()
const c = computed(() => ($slidev?.configs ?? {}) as Record<string, any>)
const text = (k: string) => computed(() => String(c.value[k] ?? '').trim())
const speaker = text('speaker'), course = text('course'), home = text('courseHome'), status = text('status'), sectionLabel = text('sectionLabel')
const drawn = computed(() => $page.value === 1 && Boolean(speaker.value || course.value))
const aims = computed(() => (Array.isArray(c.value.aims) ? c.value.aims : String(c.value.aims ?? '').split(',')).map((a: any) => String(a).trim()).filter(Boolean))
const heroWords = computed(() => String(c.value.title ?? '').trim().split(/\s+/).filter(Boolean))
const coverRoot = ref<HTMLElement | null>(null)
const mounted = ref(false)

onMounted(() => {
  const el = coverRoot.value
  if (!el) return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  // Split the hero title into words, each in a clipping wrapper, so they rise
  // in one after another like the landing title's lines.
  const hero = el.querySelector<HTMLElement>('.cover-content h2')
  if (hero && !hero.dataset.split) {
    hero.dataset.split = '1'
    const words = (hero.textContent || '').trim().split(/\s+/)
    hero.textContent = ''
    words.forEach((w, i) => {
      const wrap = document.createElement('span')
      wrap.className = 'w-wrap'
      const inner = document.createElement('span')
      inner.className = 'w'
      inner.style.setProperty('--i', String(i))
      inner.textContent = w
      wrap.appendChild(inner)
      hero.appendChild(wrap)
      if (i < words.length - 1) hero.appendChild(document.createTextNode(' '))
    })
  }
  if (reduce) mounted.value = true
  else requestAnimationFrame(() => requestAnimationFrame(() => { mounted.value = true }))
})
</script>

<template>
  <div class="slidev-layout cover cover-root" :class="{ 'is-mounted': mounted }" ref="coverRoot">
    <div v-if="drawn && status" class="corner corner-tr">{{ status }}</div>
    <div v-if="drawn && sectionLabel" class="corner corner-br">{{ sectionLabel }}</div>

    <div class="cover-content">
      <template v-if="drawn">
        <h1 v-if="speaker">{{ speaker }}</h1>
        <h1 v-if="course"><a v-if="home" class="cover-home-link" :href="home">{{ course }}</a><template v-else>{{ course }}</template></h1>
        <h2 data-split="1"><template v-for="(w, i) in heroWords" :key="i"><span class="w-wrap"><span class="w" :style="{ '--i': i }">{{ w }}</span></span>{{ i < heroWords.length - 1 ? ' ' : '' }}</template></h2>
        <p v-if="aims.length" class="cover-aims">{{ aims.join(' · ') }}</p>
      </template>
      <slot v-else />
    </div>
  </div>
</template>

<style scoped>
.cover-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 2.4rem 4rem;
}

/* corner labels */
.corner {
  position: absolute;
  right: 4rem;
  color: var(--dim);
  font-size: 1rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  opacity: 0;
  transition: opacity 1s var(--ease) 0.9s;
}
.corner-tr { top: 2.2rem; }
.corner-br { bottom: 2.2rem; }
.is-mounted .corner { opacity: 1; }

/* Re-cast the cover markdown into the hero order with flex `order`:
   author kicker → course link → hero lecture title → aims badge → rest. */
.cover-content {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  max-width: 88%;
}

/* speaker */
.cover-root :deep(.cover-content h1:first-child) {
  order: 1;
  font-size: 1rem;
  font-weight: 500;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.12em;
  line-height: 1.4;
  margin: 0 0 0.35rem;
}

/* course */
.cover-root :deep(.cover-content h1:not(:first-child)) {
  order: 2;
  font-size: 1rem;
  font-weight: 500;
  color: var(--dim);
  text-transform: uppercase;
  letter-spacing: 0.12em;
  line-height: 1.4;
  margin: 0 0 1.6rem;
}
.cover-root :deep(.cover-home-link) {
  color: inherit;
  border-bottom: 1px solid transparent;
  transition: color 0.35s var(--ease), border-color 0.35s var(--ease);
}
.cover-root :deep(.cover-home-link:hover),
.cover-root :deep(.cover-home-link:focus-visible) {
  color: var(--accent);
  border-bottom-color: var(--accent);
  outline: none;
}

/* title */
.cover-root :deep(.cover-content h2) {
  order: 3;
  margin: 0;
  font-size: 3.7rem;
  font-weight: 700;
  line-height: 0.98;
  letter-spacing: -0.02em;
  text-transform: uppercase;
  color: var(--fg);
  text-wrap: balance;
}
.cover-root :deep(.w-wrap) {
  display: inline-block;
  overflow: hidden;
  vertical-align: top;
  /* Room for descender-free caps; the clip must not cut accents (Š). */
  padding-top: 0.06em;
  margin-top: -0.06em;
}
.cover-root :deep(.w) {
  display: inline-block;
  transform: translateY(112%);
  transition: transform 0.9s var(--ease);
  transition-delay: calc(0.15s + var(--i) * 0.09s);
}
.cover-root.is-mounted :deep(.w) { transform: translateY(0); }

/* aims and any further line */
.cover-root :deep(.cover-content h3),
.cover-root :deep(.cover-content h5),
.cover-root :deep(.cover-content p) {
  order: 4;
  margin: 1.8rem 0 0;
  font-size: 1rem;
  font-weight: 500;
  color: var(--dim);
  letter-spacing: 0.08em;
  opacity: 0;
  transition: opacity 1s var(--ease) 0.7s;
}
.cover-root :deep(.cover-content h5 + h5) { margin-top: 0.6rem; }
.cover-root.is-mounted :deep(.cover-content h3),
.cover-root.is-mounted :deep(.cover-content h5),
.cover-root.is-mounted :deep(.cover-content p) { opacity: 1; }

@media (prefers-reduced-motion: reduce) {
  .corner,
  .cover-root :deep(.w),
  .cover-root :deep(.cover-content h3),
  .cover-root :deep(.cover-content h5),
  .cover-root :deep(.cover-content p) { transition: none; }
}
</style>
