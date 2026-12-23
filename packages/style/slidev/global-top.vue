<!-- The topic and section of a slide, from its headmatter: `where: P2 · 3`. It stands in the band above the title, where no title,
     figure or caption reaches it. A deck needs no copy of this file. -->
<template><div v-if="$nav.currentSlideRoute?.meta?.slide?.frontmatter?.where" class="where">{{ $nav.currentSlideRoute.meta.slide.frontmatter.where }}</div></template>
<style scoped>.where { position: absolute; right: 3.5rem; top: .7rem; font-size: 1rem; line-height: 1.2; letter-spacing: .04em; color: var(--dim); }</style>
