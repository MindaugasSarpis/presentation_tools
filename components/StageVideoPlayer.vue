<script setup>
// <StageVideoPlayer src="clip.mp4" … />: the addon's <VideoPlayer> under a second name, for a deck whose own
// components/VideoPlayer.vue shadows the addon's (Slidev lets a deck's component of the same name win). The stage's
// tools and the cue components (slidev-addon-visuals' <AtClip>, <AtClipEnd>, <ClipCue>…) find a clip through this
// player: its root `.video-player` with `data-video-fit`, the media events of its <video>, its entry in the clip
// keys' slot. The import below is this addon's own file by a relative path, so a deck's VideoPlayer.vue cannot take
// its place. Every prop, attribute, listener and slot goes through as written (`inheritAttrs: false` and
// `v-bind="$attrs"`: nothing is declared here, so nothing is renamed or defaulted twice); what the player exposes
// (nothing as of 1.0.0-rc.11) reads through the ref. Added 31 Dec 2026 for a course deck with its own player.
import { ref } from 'vue'
import VideoPlayer from './VideoPlayer.vue'

defineOptions({ inheritAttrs: false })
const inner = ref(null)
// the inner player's exposed fields, read when asked, so whatever it exposes later comes through without a change here
defineExpose(new Proxy({}, {
  get: (_, k) => inner.value?.[k],
  has: (_, k) => !!inner.value && k in inner.value,
}))
</script>

<template>
  <VideoPlayer ref="inner" v-bind="$attrs">
    <template v-for="(_, name) in $slots" #[name]="scope"><slot :name="name" v-bind="scope || {}" /></template>
  </VideoPlayer>
</template>
