<!--
  LineSlope — the example deck's demo: five points, a line through the origin whose slope a slider moves, and the sum
  of the squared misses. It uses the kit the way a lecture's demo does (DemoFrame, DemoPlot, DemoAxes, DemoSlider,
  DemoButtons, DemoReadout, useData, useDemoSync, useAxis, fmt, fits).
-->
<script setup>
import { computed } from 'vue'
import DemoFrame from '../../components/demo/DemoFrame.vue'
import DemoPlot from '../../components/demo/DemoPlot.vue'
import DemoAxes from '../../components/demo/DemoAxes.vue'
import DemoSlider from '../../components/demo/DemoSlider.vue'
import DemoButtons from '../../components/demo/DemoButtons.vue'
import DemoReadout from '../../components/demo/DemoReadout.vue'
import { useData } from '../../demo/useData.js'
import { useDemoSync } from '../../demo/useDemoSync.js'
import { useAxis, usePlotBox } from '../../demo/useAxis.js'
import { fmt } from '../../demo/fmt.js'
import { lineS } from '../../demo/fits.js'

const data = useData('line')
const ready = computed(() => !!data.value?.x)
const state = useDemoSync('LineSlope', { a: 1.5 })
const box = usePlotBox()
const ax = useAxis(() => ({
  x: { min: 0, max: 6, step: 1, minor: 2, label: '*x*' },
  y: { min: 0, max: 12, step: 2, minor: 2, label: '*y*' },
}), box)
const S = computed(() => (ready.value ? lineS(data.value.x, data.value.y, state.a, 0) : 0))
const rows = computed(() => [
  { label: '*a*', value: fmt(state.a, { digits: 2 }), tone: 'accent' },
  { label: '*S*', value: fmt(S.value, { digits: 2 }) },
])
</script>

<template>
  <DemoFrame :ready="ready" instruction="Move the slope a.">
    <template #plot>
      <DemoPlot :box="box" label="five points and a line through the origin">
        <g v-if="ax.ready">
          <line class="dm-line" :x1="ax.x(0)" :y1="ax.y(0)" :x2="ax.x(6)" :y2="ax.y(6 * state.a)" />
          <circle v-for="(x, i) in data.x" :key="i" class="dm-point" :cx="ax.x(x)" :cy="ax.y(data.y[i])" r="4" />
          <DemoAxes :axis="ax" />
        </g>
      </DemoPlot>
    </template>
    <template #controls>
      <DemoSlider v-model="state.a" label="slope *a*" :min="0" :max="3" :step="0.05" :format="{ digits: 2 }" />
      <DemoButtons :buttons="[{ id: 2, label: '2' }]" reset @press="(v) => (state.a = v)" @reset="state.$reset()" />
    </template>
    <template #readout>
      <DemoReadout :rows="rows" />
    </template>
  </DemoFrame>
</template>
