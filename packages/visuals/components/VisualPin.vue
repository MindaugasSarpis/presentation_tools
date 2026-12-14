<script setup>
// <VisualPin of="lis" anchor="block" :dx="14" :dy="-8" left="640px" top="410px">LIS</VisualPin>
// A word that stays beside a part of a visual while the camera moves. The visual's builder sends where
// its anchors are on screen as each frame is drawn (the event `slidev-visuals:pin`: { name, pins: { id:
// [x, y] } }, shares of the frame); this follows `anchor` of the object named `of`, `dx`, `dy` slide
// pixels off it. Where no frame is drawn (the fallback's plates and stills, print, the presenter's
// preview) it stands at `left`, `top`: give it the place the slide's settled pose puts the part.
// It is placed within its offset parent, which must be the slide (the layout, or a full-frame wrapper such as
// <AtClipEnd>): not inside a card or another positioned box. Its `transform` is its own (no CSS transform on its class).
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  of: { type: String, required: true },
  anchor: { type: String, required: true },
  dx: { type: Number, default: 0 },
  dy: { type: Number, default: 0 },
  left: { type: String, default: '50%' },
  top: { type: String, default: '50%' },
})
const el = ref(null)
const EVENT = 'slidev-visuals:pin'
function onPin(e) {
  const d = e.detail, p = d?.name === props.of ? d.pins?.[props.anchor] : null, node = el.value
  if (!p || !node) return
  const box = node.offsetParent
  if (!box) return   // not laid out: another slide's
  node.style.left = '0'; node.style.top = '0'
  node.style.transform = `translate3d(${(p[0] * box.clientWidth + props.dx).toFixed(1)}px, ${(p[1] * box.clientHeight + props.dy).toFixed(1)}px, 0)`
}
onMounted(() => window.addEventListener(EVENT, onPin))
onBeforeUnmount(() => window.removeEventListener(EVENT, onPin))
</script>

<template>
  <div ref="el" class="visual-pin" :style="{ left, top }"><slot /></div>
</template>

<style>
.slidev-layout .visual-pin { position: absolute; margin: 0; will-change: transform; }
</style>
