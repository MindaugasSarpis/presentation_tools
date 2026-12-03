// What a slide's component needs to draw into the world, shared by <StageDepthGrains> and
// <StageTakeover> (a clip's last frame handed over to grains): the world's handles as
// Stage.vue leaves them on the page, and a wait for a world that is still booting.
//
//   stageHandles()  → { api (root.__space: setPose, flying, …), h (canvas.__space: scene,
//                       composer, tier), camera (the one the render pass draws with), canvas }
//                     or null where the stage has fallen back or has not booted
//   fellBack()      → whether the stage has fallen back (html[data-stage-fallback])
//   waitForStage(wanted, { onLate, lateMs }) → the handles once the world is up, or null when
//                     `wanted()` turns false (the slide was left) or the stage falls back. A
//                     world still booting after `lateMs` (8 s) is waited for all the same (a
//                     slow machine's boot, rc.3); `onLate()` runs once then: the slide's plate
//                     meanwhile (wantPlate), never a bare still where a plate exists
//   wantPlate(slide)  → asks the stage for this slide's plate while its world boots
//                     ('slidev-stage:plate-wanted'; Stage.vue plays it until the world runs)
//   whenWorldShows(fn, { now }) → fn() each time html[data-stage-layer] turns to the world (from
//                     the plate or the still: a rebuilt world or a late one taking the slide back),
//                     and at once with `now` when it is the world already; → stop(). A
//                     MutationObserver: fn runs in the task that set the mark, before that frame is
//                     painted, so what it shows (the component's still) is there in that frame.
//   canvasShown(canvas, { timeout }) → resolves once the world's canvas is all there: a world
//                     that has just booted (or been rebuilt) fades in (Stage.vue .field, 1.2 s), and a
//                     still that covered its hand-back goes only then (at the latest after `timeout`)

export function stageHandles(doc = document) {
  const rootEl = doc.querySelector('.stage');
  if (rootEl?.dataset.stageFallback) return null;
  const canvas = rootEl?.querySelector('canvas');
  const api = rootEl?.__space, h = canvas?.__space;
  const camera = h?.composer?.passes?.[0]?.camera;
  if (!api || !h?.scene || !camera) return null;
  return { api, h, camera, canvas };
}

export const fellBack = (doc = document) => !!doc.documentElement.dataset.stageFallback;

// the world mounts with the deck and may not be up yet (a reload on this slide, a slow boot)
export async function waitForStage(wanted = () => true, { onLate = null, lateMs = 8000, everyMs = 100, doc = globalThis.document } = {}) {
  const t0 = Date.now();
  let late = false;
  for (;;) {
    const s = stageHandles(doc);
    if (s || !wanted() || fellBack(doc)) return s;
    if (!late && Date.now() - t0 >= lateMs) { late = true; try { onLate?.(); } catch (e) { console.warn('stage: hand-over —', e); } }
    await new Promise((r) => setTimeout(r, everyMs));
  }
}

export function wantPlate(slide) {
  try { window.dispatchEvent(new CustomEvent('slidev-stage:plate-wanted', { detail: { slide } })); } catch { /* no window */ }
}

// the layers in which the world draws the slide (stage/fallback.js, layerNow)
export const worldLayer = (l) => l === 'world' || l === 'world-floor';

export function whenWorldShows(fn, { now = false, doc = globalThis.document, Observer = globalThis.MutationObserver } = {}) {
  const html = doc.documentElement;
  let was = worldLayer(html.dataset.stageLayer);
  const check = () => {
    const on = worldLayer(html.dataset.stageLayer);
    if (on && !was) { try { fn(); } catch (e) { console.warn('stage: hand-over —', e); } }
    was = on;
  };
  const mo = new Observer(check);
  mo.observe(html, { attributes: true, attributeFilter: ['data-stage-layer'] });
  if (now && was) { try { fn(); } catch (e) { console.warn('stage: hand-over —', e); } }
  return () => mo.disconnect();
}

export function canvasShown(el, { timeout = 3000, raf = globalThis.requestAnimationFrame, style = globalThis.getComputedStyle } = {}) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const look = () => {
      let o = 1;
      try { o = Number(style(el).opacity); } catch { /* gone: nothing to wait for */ }
      if (!(o < 0.99) || Date.now() - t0 >= timeout) resolve();
      else raf(look);
    };
    look();
  });
}
