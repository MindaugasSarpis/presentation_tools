<script setup>
// <StageRest />: the page is the picture on this slide, and the world rests under it (stage/rest.js), as the slide key
// `space: { rest: true }` says. For a component that is its own page picture (four looping tiles, a full-frame photo):
// it claims the rest while its slide is the live one, in the audience's window and the presenter's; the overview and
// the previews never do. `:on="false"` lets go.
import { watch, onBeforeUnmount } from 'vue'
import { useIsSlideActive, useSlideContext } from '@slidev/client'
import { claimRest } from '../stage/rest.js'

const props = defineProps({ on: { type: Boolean, default: true } })
const { $renderContext } = useSlideContext()
const active = useIsSlideActive()
let release = null
const live = () => !!active.value && props.on && ['slide', 'presenter'].includes($renderContext?.value)
watch(live, (now) => {
  if (now && !release) release = claimRest()
  else if (!now && release) { release(); release = null }
}, { immediate: true })
onBeforeUnmount(() => { release?.(); release = null })
</script>

<template><span class="stage-rest" hidden aria-hidden="true" /></template>
