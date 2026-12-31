// The addon's Vite plugins, for a deck that wants them without the addon (or a test). The addon itself uses them from
// vite.config.mjs (fixes, figure hashes, resolve, chunk split) and setup/vite-plugins.ts (the deck's content).
export { manualChunks } from './chunks.mjs'
export { courseContent, contentPaths, dataModule, DATA_ID, DATASETS_ID } from './content.mjs'
export { figureHash, withHashes, FIGURE_URL } from './figure-hash.mjs'
export { applyFix, countdown, FIXES, fixesPlugin, fixFor, FixError, runnerLines, versionOf } from './fixes.mjs'
export { katexCss, resolvePlugin, SHARED } from './resolve.mjs'
