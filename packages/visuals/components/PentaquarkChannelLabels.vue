<script setup>
// <PentaquarkChannelLabels of="channels" :pose="{ at: [0, 0.4, 0.3], dist: 13, yaw: 30, pitch: 36 }" :shown="$clicks > 0" />
// The words of the `pentaquark-channels` field: under each tower its channel (the decaying hadron, then the final
// state), at the left of each row the system a state would show in, and the legend that says what height and colour
// mean. Since pentaquark-channels 1.0.1 they are its spec's `labels` (scene.yaml), drawn by <VisualLabels>; this is
// that component with the unit named, and the props it had: of, pose, legend, shown, object, aspect (VisualLabels.vue
// says what each does).
import VisualLabels from './VisualLabels.vue'

defineProps({
  of: { type: String, default: 'channels' },
  pose: { type: Object, default: null },
  legend: { type: Boolean, default: true },
  shown: { type: Boolean, default: true },
  object: { type: Object, default: null },
  aspect: { type: Number, default: 16 / 9 },
})
</script>

<template>
  <VisualLabels unit="pentaquark-channels" :of="of" :pose="pose" :legend="legend" :shown="shown" :object="object" :aspect="aspect" />
</template>
