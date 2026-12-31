// The slide the deck was on before the current one, for a component that acts differently on a forward step than on
// a jump or a step back (<CollisionRun>). One watcher a page, made by the first component that asks, kept as the slide
// changes (flush: 'sync'), so it is right before any slide's entry runs: a watcher in the pre-flush queue runs after
// the entries made before it (the stage's own trackPrev, stage/slide-hooks.js, which the stage does not export).
// Until the deck has moved once it is null: a slide opened directly was not stepped into.
//
//   slideFrom(() => nav.currentSlideNo.value) → { prev }
import { watch, effectScope } from 'vue'

let hist = null, scope = null
function forget() { scope?.stop(); scope = null; hist = null }
export function slideFrom(current) {
  if (!hist) {
    const h = { prev: null }
    scope = effectScope(true)
    scope.run(() => watch(current, (n, old) => { h.prev = old ?? null }, { flush: 'sync' }))
    hist = h
  }
  return hist
}
// (tests) forget the watcher and its history holder, so the next call makes one for its own source
export const resetSlideFrom = forget
// a dev server's reload of this module would leave the old watcher running beside the new one
if (import.meta.hot) import.meta.hot.dispose(forget)
