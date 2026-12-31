// The addon's Vite settings. Slidev merges a vite.config.{js,ts,mjs,mts} found in each of its roots (the theme, every
// addon, then the deck's folder, which wins) over its own: @slidev/cli 53, resolveViteConfigs. No import of `vite`
// here: the file is loaded from the addon's folder, where the deck's Vite may not resolve.
//
//   fixesPlugin    the two build-time fixes (lib/vite/fixes.mjs): the runner's output lines, the countdown past zero
//   figureHash     `?v=<hash>` on every figure URL of a built deck (lib/vite/figure-hash.mjs)
//   resolvePlugin  `katex-css`, and one copy of explain3d and presentation-style (lib/vite/resolve.mjs)
//   manualChunks   Shiki and the Monaco types split along their dynamic imports (lib/vite/chunks.mjs)
//
// The deck's datasets registry and data files: setup/vite-plugins.ts (it needs the headmatter).
import { manualChunks } from './lib/vite/chunks.mjs'
import { figureHash } from './lib/vite/figure-hash.mjs'
import { fixesPlugin } from './lib/vite/fixes.mjs'
import { resolvePlugin } from './lib/vite/resolve.mjs'

export default {
  plugins: [fixesPlugin(), figureHash(), resolvePlugin()],
  build: {
    rollupOptions: {
      output: { manualChunks },
    },
  },
}
