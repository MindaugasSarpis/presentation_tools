// What a slide's component needs to draw into the world, shared by <StageDepthGrains> and
// <StageTakeover> (a clip's last frame handed over to grains): the world's handles as
// Stage.vue leaves them on the page, and a wait for a world that is still booting.
//
//   stageHandles()  → { api (root.__space: setPose, flying, …), h (canvas.__space: scene,
//                       composer, tier), camera (the one the render pass draws with), canvas }
//                     or null where the stage has fallen back or has not booted
//   fellBack()      → whether the stage has fallen back (html[data-stage-fallback])
//   waitForStage(wanted) → the handles once the world is up (8 s at most), or null when
//                     `wanted()` turns false (the slide was left) or the stage falls back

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

// the world mounts with the deck and may not be up yet (a reload on this slide)
export async function waitForStage(wanted = () => true) {
  for (let i = 0; i < 80; i++) {
    const s = stageHandles();
    if (s || !wanted() || fellBack()) return s;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}
