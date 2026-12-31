<script setup>
// <VisualCore id="trigger" fallback="/figures/lhcb-cavern.jpg" />: one of the scene cores (index.js CORES) on its
// slide, full frame (position absolute, inset 0), in place of a talk's own <Name>Scene.vue wrapper. The core's module
// (its own chunk, lib/core/registry.js) starts loading as the component mounts, which Slidev does for the slides next
// to the current one; the lifecycle is lib/core/mount.js: made on the first entry in the live slide or the presenter
// view, started again on each entry, paused off its slide and while the tab is hidden, ended on unmount.
// The `fallback` picture (a path under the deck's public/, dimmed to `dim`) stands in, and no canvas is drawn,
// off the live views (overview, print, the presenter's next-slide preview), without WebGL2 (or float targets where
// the core needs them), under prefers-reduced-motion, when the core throws as it is made, and after a lost context.
// `options` go to create<Name>Scene over the core's defaults (each core's header lists its options; `onLost` is this
// component's). `sound`: false silences the cores that sound (timepix, touch, trigger, web; pet-ring's ticks). The
// presenter's window is always silent, as the stage's own sound is (stageAudio, the music): there the core is made
// with `sound: false`, read when its module loads, and a deck's own `sound` or `onHit` in `options` is dropped there,
// so the audience's window alone sounds.
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { mountCore, assetPath, browserChecks, coreSound, coreOptions, LIVE_CONTEXTS } from '../lib/core/mount.js'
import { coreOf } from '../lib/core/registry.js'

const props = defineProps({
  id: { type: String, required: true },
  fallback: { type: String, default: '' },
  options: { type: Object, default: () => ({}) },
  sound: { type: Boolean, default: true },
  dim: { type: Number, default: 0.55 },
})
const core = coreOf(props.id)
const { isPrintMode, isPresenter } = useNav()
const { $renderContext } = useSlideContext()
const active = useIsSlideActive()
const live = computed(() => LIVE_CONTEXTS.includes($renderContext?.value) && !isPrintMode?.value)
const root = ref(null)
const canvas = ref(null)
const veil = ref(null)
const failed = ref(false)
const showFallback = computed(() => failed.value || !live.value)
const src = computed(() => assetPath(props.fallback, import.meta.env.BASE_URL))

let m = null
const onVisibility = () => m?.hidden(document.hidden)
onMounted(() => {
  m = mountCore({
    id: props.id,
    load: () => core.load({ sound: coreSound(props.sound, { presenter: isPresenter?.value }) }),
    canvas: canvas.value,
    container: root.value,
    options: coreOptions({ ...(core.veil ? { veil: veil.value } : {}), ...props.options }, { presenter: isPresenter?.value }),
    needs: { float: core.float },
    live: () => live.value,
    checks: browserChecks(),
    onFallback: () => { failed.value = true },
  })
  m.preload()   // the module now, while the slide is a neighbour: no wait on its entry, none on a dropped line
  m.hidden(document.hidden)
  document.addEventListener('visibilitychange', onVisibility)
  watch([active, live], ([on, isLive]) => (on && isLive ? m.enter() : m.leave()), { immediate: true })
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibility)
  m?.dispose()
  m = null
})
// restart(): the core's own restart, as on an entry; scene: the core's { setPaused, restart, dispose }, or null
const restart = () => m?.scene?.restart()
defineExpose({ restart, get scene() { return m?.scene ?? null } })
</script>

<template>
  <div ref="root" class="vc-root" data-full-bleed :data-scene="id">
    <canvas v-show="!showFallback" ref="canvas" class="vc-canvas" aria-hidden="true"></canvas>
    <div v-if="core.veil" v-show="!showFallback" ref="veil" class="vc-veil" aria-hidden="true"></div>
    <img v-if="showFallback && fallback" class="vc-fallback" :src="src" :style="{ opacity: dim }" alt="" />
  </div>
</template>

<style scoped>
.vc-root { position: absolute; inset: 0; background: #000; overflow: hidden; }
.vc-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
/* timepix drives this element's opacity: two dark corners while the first particles cross (TimepixScene's .scene-veil) */
.vc-veil {
  position: absolute; inset: 0; pointer-events: none;
  background:
    radial-gradient(ellipse 50% 58% at 0% 0%, rgba(0,0,0,.95) 0%, rgba(0,0,0,.95) 50%, rgba(0,0,0,0) 100%),
    radial-gradient(ellipse 44% 54% at 100% 100%, rgba(0,0,0,.95) 0%, rgba(0,0,0,.95) 50%, rgba(0,0,0,0) 100%);
}
.vc-fallback { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
</style>
