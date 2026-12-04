// The content scrim's opacity on a slide (Stage.vue lays it over the world, under the slide): the
// slide's `space.dim`, else none at a stop, else its layout's (the deck's `stage.layoutDim` over
// these defaults), else the deck's `stage.dim`, else 0.6. <StageTakeover> reads it for its warning.
export const LAYOUT_DIM = { cover: 0.15, section: 0.15, statement: 0.15, fact: 0.15, quote: 0.15 };
export const CONTENT_DIM = 0.6;

export function scrimDim({ space, layout, stage, stop = false } = {}) {
  const fm = space?.dim;
  if (fm != null && Number.isFinite(Number(fm))) return Math.min(1, Math.max(0, Number(fm)));
  if (stop) return 0;
  const byLayout = { ...LAYOUT_DIM, ...(stage?.layoutDim || {}) };
  const content = Number.isFinite(Number(stage?.dim)) ? Number(stage.dim) : CONTENT_DIM;
  return byLayout[layout] ?? content;
}
