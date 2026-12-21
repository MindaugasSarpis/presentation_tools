// The stage's layer for a deck's own code: what stands under the slide, as `html[data-stage-layer]` says it
// (stage/fallback.js LAYERS; README, "When the world cannot run"). LPPM read the attribute through a
// MutationObserver of its own (setup/motion.js) and keyed CSS on it (`.dom-only`); the library repeated it.
//
//   import { useStageLayer, NoWorld } from 'slidev-addon-stage'
//   const layer = useStageLayer()      // a ref: 'world', 'world-floor', 'plate', 'living', 'still', or '' before the stage mounts
//   <NoWorld> … </NoWorld>             // its slot only where no live world runs: plate, living or still
//
// One observer per page, whichever copy of the package asks (stage/shared.js), started on the first call; the ref is
// the page's, read-only to the deck. Vue alone, so node can hold it to account (test/fallback.test.mjs).
import { defineComponent, readonly, shallowRef } from 'vue';
import { shared } from './shared.js';
import { LAYERS } from './fallback.js';

// the layers that are the live world: under reduced motion with `motion: floor` the world runs all the same
export const WORLD_LAYERS = ['world', 'world-floor'];
export const NO_WORLD_LAYERS = LAYERS.filter((l) => !WORLD_LAYERS.includes(l));

// a layer the stage has set and that is not the world (an empty or unknown one is neither: the stage is not up)
export const noWorld = (layer) => NO_WORLD_LAYERS.includes(layer);

const state = shared('stage-layer', () => ({ layer: shallowRef(''), observer: null, view: null }));

function observe() {
  if (state.observer || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const html = document.documentElement;
  const read = () => { state.layer.value = html?.dataset?.stageLayer || ''; };
  read();
  state.observer = new MutationObserver(read);
  state.observer.observe(html, { attributes: true, attributeFilter: ['data-stage-layer'] });
}

export function useStageLayer() {
  observe();
  return (state.view ??= readonly(state.layer));
}

// <NoWorld>: its slot where the world does not run (a plate, the living still, the still alone), nothing over the
// live world or before the stage has said which. The slot as it is, no wrapper.
export const NoWorld = defineComponent({
  name: 'NoWorld',
  setup(_, { slots }) {
    const layer = useStageLayer();
    return () => (noWorld(layer.value) ? slots.default?.() : null);
  },
});

// tests: the observer let go, the ref back to ''
export function _resetStageLayer() {
  state.observer?.disconnect?.();
  state.observer = null;
  state.layer.value = '';
}
