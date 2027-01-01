<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useSlideContext } from '@slidev/client'
import { css as lookRules } from '../../look/colours.js'

// The cover, on the deck's first slide drawn from the headmatter:
//   title         the large line
//   speaker       first small line, in the accent (`presenter` is a setting of Slidev itself: the presenter view)
//   course        second small line; courseHome (an address) makes it a link
//   aims          a list, written as words under the title
//   status        top right; sectionLabel: bottom right
// Without `speaker` and `course`, and on every later slide with this layout, the slide's own markdown is shown
// (# speaker, # course, ## title, ##### aims).
//
// In the look course-2027 (`look: course-2027`) every cover has no markdown body and is drawn from the headmatter:
//   course, courseTerm   the top line (course links to courseHome, else to the folder above the deck)
//   courseWeek           "Lecture N"
//   title                set as it is written, at a size chosen by its length
//   aims                 of the cover's own frontmatter, as words; aimNames maps a short name to its words
//   courseLectures       the number of lectures: the course drawn as a row of ticks, this one marked
//   speaker              under the axis
const { $slidev, $page, $frontmatter } = useSlideContext()
const c = computed(() => ($slidev?.configs ?? {}) as Record<string, any>)
const text = (k: string) => computed(() => String(c.value[k] ?? '').trim())
const speaker = text('speaker'), course = text('course'), home = text('courseHome'), status = text('status'), sectionLabel = text('sectionLabel')
const drawn = computed(() => $page.value === 1 && Boolean(speaker.value || course.value))
const aims = computed(() => (Array.isArray(c.value.aims) ? c.value.aims : String(c.value.aims ?? '').split(',')).map((a: any) => String(a).trim()).filter(Boolean))
const heroWords = computed(() => String(c.value.title ?? '').trim().split(/\s+/).filter(Boolean))

const is2027 = computed(() => lookRules === 'course-2027')
const aimNames = computed(() => (c.value.aimNames && typeof c.value.aimNames === 'object' ? c.value.aimNames : {}) as Record<string, string>)
const aims2027 = computed(() => {
  const raw = ($frontmatter as any)?.aims ?? []
  const list = Array.isArray(raw) ? raw : String(raw).split(',')
  return list.map((a: string) => aimNames.value[String(a).trim()] ?? String(a).trim()).filter(Boolean)
})
const heroTitle = computed(() => String(c.value.title ?? '').trim())
const heroSize = computed(() => {
  const n = heroTitle.value.length
  return n <= 18 ? 'xl' : n <= 30 ? 'lg' : n <= 44 ? 'md' : 'sm'
})
const lectureCount = computed(() => Math.max(0, Math.floor(Number(c.value.courseLectures) || 0)))
const lectureNo = computed(() => Number(c.value.courseWeek))
const courseHome2027 = computed(() => home.value || (import.meta.env.BASE_URL || '/').replace(/[^/]+\/$/, '') || '/')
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
  <div v-if="is2027" class="slidev-layout cover cover-2027">
    <div class="c27-top">
      <a class="c27-course" :href="courseHome2027" title="Course home">{{ course }}</a>
      <span>{{ c.courseTerm }}</span>
    </div>
    <div class="c27-main">
      <div class="c27-no">Lecture {{ lectureNo }}</div>
      <h1 class="c27-title" :class="'c27-' + heroSize">{{ heroTitle }}</h1>
      <p v-if="aims2027.length" class="c27-aims">Aims: {{ aims2027.join(', ') }}</p>
    </div>
    <div class="c27-foot">
      <div v-if="lectureCount > 1" class="c27-axis" aria-hidden="true">
        <span
          v-for="i in lectureCount" :key="i" class="c27-tick"
          :class="{ now: i === lectureNo, past: i < lectureNo }"
        ><i></i>{{ i }}</span>
      </div>
      <div class="c27-who">{{ speaker }}</div>
    </div>
  </div>
  <div v-else class="slidev-layout cover cover-root" :class="{ 'is-mounted': mounted }" ref="coverRoot">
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

<style>
/* The cover of a 2027 deck. Every rule names .cover-2027. */
.course-2027 .slidev-layout.cover-2027 {
  display: grid;
  grid-template-rows: auto 1fr auto;
  height: 100%;
  padding: 1.85rem 3.25rem 1.6rem;
  background: var(--bg);
  color: var(--fg);
}
.course-2027 .cover-2027 .c27-top {
  display: flex;
  justify-content: space-between;
  gap: 2rem;
  padding-right: 4.2rem;                 /* the menu's two buttons */
  font-size: 1rem;
  color: var(--fg-2);
}
.course-2027 .cover-2027 .c27-course { color: var(--fg-2); border: none; text-decoration: none; }
.course-2027 .cover-2027 .c27-course:hover,
.course-2027 .cover-2027 .c27-course:focus-visible { color: var(--accent); outline: none; }
.course-2027 .cover-2027 .c27-main { align-self: center; padding-bottom: 0.4rem; }
.course-2027 .cover-2027 .c27-no { font-size: 1.5rem; font-weight: 600; color: var(--accent); margin-bottom: 0.7rem; }
.course-2027 .cover-2027 .c27-title {
  margin: 0;
  padding: 0;
  font-weight: 600;
  line-height: 1.02;
  letter-spacing: -0.032em;
  color: var(--fg);
  text-wrap: balance;
}
.course-2027 .cover-2027 .c27-xl { font-size: 6rem; }
.course-2027 .cover-2027 .c27-lg { font-size: 5rem; }
.course-2027 .cover-2027 .c27-md { font-size: 4rem; }
.course-2027 .cover-2027 .c27-sm { font-size: 3.2rem; line-height: 1.06; }
.course-2027 .cover-2027 .c27-aims { margin: 1.3rem 0 0; font-size: 1.25rem; line-height: 1.3; color: var(--fg-2); }
/* The course as an axis: one tick a lecture, the lectures given filled, this one marked. */
.course-2027 .cover-2027 .c27-axis {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  border-top: 1.5px solid var(--hair-strong);
}
.course-2027 .cover-2027 .c27-tick {
  position: relative;
  padding-top: 0.75rem;
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: var(--dim);
}
.course-2027 .cover-2027 .c27-tick i {
  position: absolute;
  left: 0;
  top: 0;
  width: 1.5px;
  height: 0.5rem;
  background: var(--hair-strong);
}
.course-2027 .cover-2027 .c27-tick.past i { background: var(--dim); }
.course-2027 .cover-2027 .c27-tick.now { color: var(--accent); font-weight: 700; }
.course-2027 .cover-2027 .c27-tick.now i { width: 100%; height: 0.3rem; top: -1.5px; background: var(--accent); }
.course-2027 .cover-2027 .c27-who { margin-top: 0.9rem; font-size: 1rem; color: var(--fg-2); }
</style>
