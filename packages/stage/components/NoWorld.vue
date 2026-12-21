<script setup>
// <NoWorld> … </NoWorld>: its slot only where the world does not run (html[data-stage-layer] plate, living or still),
// nothing over the live world or before the stage has said which. Here so a slide can write it without an import;
// a deck's script imports the same from the package (stage/stage-layer.js).
import { useStageLayer, noWorld } from '../stage/stage-layer.js'

const layer = useStageLayer()
</script>

<template><slot v-if="noWorld(layer)" /></template>
