// The chunk split of a built deck. Slidev's own `manualChunks` (@slidev/cli 53, `createConfigPlugin`) puts ALL of
// Shiki, every grammar and theme, into one chunk `modules/shiki`, and all the Monaco type declarations into one chunk
// `monaco/bundled-types`; the entry preloads both: 3.6 MB (gzip) of JavaScript before slide 1 of a deck with a Python
// runner block. Returning nothing for those modules lets the bundler split them along their own dynamic imports: the
// entry preloads 0.17 MB, and the editor, its types and a grammar load with the first slide that holds a runner block
// (a deck on Slow 4G with a 4x slower CPU: slide 1 after 4.2 s instead of 41.3 s, Nov 2026).
//
// The two rules kept are Slidev's: the icons in one chunk, Vue and file-saver each in their own. Compare with Slidev's
// function after a Slidev upgrade. A deck's own vite.config wins over this one (Slidev merges the addons' first).
const OWN_CHUNK = ['file-saver', 'vue', '@vue']

export function manualChunks(id) {
  if (id.startsWith('~icons/'))
    return 'modules/unplugin-icons'
  const dep = OWN_CHUNK.find((name) => id.includes(`/node_modules/${name}`))
  if (dep)
    return `modules/${dep.replace('@', '').replace('/', '-')}`
  // everything else, Shiki and the Monaco types included: the bundler decides
  return undefined
}
