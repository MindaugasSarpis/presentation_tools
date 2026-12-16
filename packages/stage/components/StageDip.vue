<script setup>
// The black of a dip (`space.dip`, stage/dip.js), over the slides: mounted from the addon's global-top layer, driven
// by html[data-stage-dip] that Stage.vue sets in the audience's window (down: going black over --stage-dip-down,
// hold: black, open: opening over --stage-dip-up; gone: none). Not in print. Never in a recorder's plate nor in a
// still (--stills): both are the world alone, and the recorder and the shots hide this black with what else the stage
// draws live over them (bin/lib/record-page.mjs STAGE_OVER_WORLD). In the fallback it plays once, live, over the plate.
</script>

<template><div class="stage-dip" aria-hidden="true" /></template>

<style>
.stage-dip { position: absolute; inset: 0; z-index: 40; pointer-events: none; background: #000206; opacity: 0; }
html[data-stage-dip="down"] .stage-dip { opacity: 1; transition: opacity var(--stage-dip-down, 0.5s) linear; }
html[data-stage-dip="hold"] .stage-dip { opacity: 1; }
html[data-stage-dip="open"] .stage-dip { opacity: 0; transition: opacity var(--stage-dip-up, 1.6s) linear; }
/* words of a slide reached through a dip: they come as the black opens, not over the slide before */
html[data-stage-dip="down"] .stage-after-dip, html[data-stage-dip="hold"] .stage-after-dip { opacity: 0; }
html[data-stage-dip="open"] .stage-after-dip { opacity: 1; transition: opacity 0.8s ease; }
</style>
