<!-- A picture inside a script: small, so the build writes it into the JavaScript, as an address and as its text. -->
<script setup lang="ts">
import address from './mark.svg'
import text from './mark.svg?raw'
</script>

<template><div class="mark"><img :src="address" width="20" /><span v-html="text" /></div></template>
