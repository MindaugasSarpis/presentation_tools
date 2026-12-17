import { CanvasTexture, LinearFilter, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import { shared } from './shared.js';

// Text sprites for the stage. Both draw to a canvas and hang the texture on a
// Sprite (always camera-facing, drawn without depth so a label never sinks into
// the scene it names); drawn before their face was in, once more when it is.

// How a label's text is cut into runs. The default is one plain run; a plugin
// may install its own (the hadron plugin sets particle names' flavours as
// subscripts: Λb⁰, Σc⁺, Pc(4312)⁺). A run is { t: string, sub: boolean }.
// Both settings are one per page, shared by every copy of the package (shared.js).
const style = shared('labels', () => ({
  segmenter: (text) => [{ t: String(text ?? ''), sub: false }],
  font: '"Space Grotesk", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
}));
export function setLabelSegmenter(fn) { if (typeof fn === 'function') style.segmenter = fn; }
export function setLabelFont(family) { if (family) style.font = family; }

// One-line, uppercase, tracked label (axis ticks, station names, track ends).
// worldH: sprite height in world units.
export function makeLabel(text, { px = 44, color = '#8b97a6', weight = 600, worldH = 0.6, letterSpacing = 0.12, upper = true } = {}) {
  // subscripts are drawn smaller and lower, the rest tracked with hair spaces
  const segs = style.segmenter(upper ? String(text).toUpperCase() : String(text))
    .map((g) => ({ t: g.sub ? g.t : g.t.split('').join(String.fromCharCode(8202)), sub: g.sub }));
  const paint = () => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const total = segs.reduce((w, g) => w + measure(ctx, g, px, weight), 0);
    const w = Math.ceil(total * (1 + letterSpacing * 0.5)) + px;
    c.width = w; c.height = Math.ceil(px * 1.5);
    ctx.fillStyle = color; ctx.textBaseline = 'middle';
    drawSegments(ctx, segs, px / 2, c.height / 2, px, weight);
    const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter; tex.generateMipmaps = false;
    return { tex, aspect: c.width / c.height };
  };
  const { tex, aspect } = paint();
  const mat = new SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, opacity: 0.9 });
  const s = new Sprite(mat);
  s.scale.set(worldH * aspect, worldH, 1);
  againWhenFaceIn(s, `${weight} ${px}px ${style.font}`, segs.map((g) => g.t).join(''), paint, (a) => s.scale.set(worldH * a, worldH, 1));
  return s;
}

// Multi-line, mixed-case text (a quotation, station notes). `height` is the
// height of one line in world units; `pos` is the top-left corner.
export function makeText(text, { height = 0.5, color = '#f2f5f9', weight = 500, px = 40, lineHeight = 1.3 } = {}) {
  const lines = String(text).split('\n');
  const segLines = lines.map((l) => style.segmenter(l));
  const paint = () => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const w = Math.ceil(Math.max(...segLines.map((segs) => segs.reduce((acc, g) => acc + measure(ctx, g, px, weight), 0)))) + px;
    c.width = w; c.height = Math.ceil(px * lineHeight * lines.length + px * 0.5);
    ctx.fillStyle = color; ctx.textBaseline = 'top';
    segLines.forEach((segs, i) => drawSegments(ctx, segs, px / 2, px * 0.25 + i * px * lineHeight, px, weight, 'top'));
    const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace; tex.minFilter = LinearFilter; tex.generateMipmaps = false;
    return { tex, aspect: c.width / c.height };
  };
  const { tex, aspect } = paint();
  const mat = new SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, opacity: 0.95 });
  const s = new Sprite(mat);
  const worldH = height * lines.length * lineHeight;
  s.scale.set(worldH * aspect, worldH, 1);
  s.center.set(0, 1);   // anchor at the top-left so `pos` is where the first line starts
  againWhenFaceIn(s, `${weight} ${px}px ${style.font}`, lines.join(''), paint, (a) => s.scale.set(worldH * a, worldH, 1));
  return s;
}

// (rc.10) A canvas draws its text in whatever face is in when it draws, and a label is drawn once: drawn before the
// deck's web font had loaded, it stayed in the fallback face for the talk (LPPM, 16 Dec 2026: slide 11's names at
// weight 600, drawn before any Space Grotesk face had come). When document.fonts says the face is not in for these
// characters, it is asked for, and once it is in the label is painted again: a new canvas and texture (a texture keeps
// the size it was first sent to the GPU at, and the new face measures differently), the sprite's proportions set to
// it, the old texture let go. A label disposed meanwhile (its station let go) is left alone. A face that never comes
// (offline, a font list check() cannot read) leaves the first drawing, as before. The library's hex-board does the
// same since 1.0.1.
function againWhenFaceIn(sprite, font, text, paint, setAspect, fonts = globalThis.document?.fonts) {
  if (!fonts?.check || !fonts?.load) return;
  let have = true;
  try { have = fonts.check(font, text || ' '); } catch { return; }
  if (have) return;
  let gone = false;
  sprite.material.addEventListener('dispose', () => { gone = true; });
  let asked;
  try { asked = fonts.load(font, text || ' '); } catch { return; }
  Promise.resolve(asked).then(() => {
    if (gone) return;
    const old = sprite.material.map, { tex, aspect } = paint();
    sprite.material.map = tex; setAspect(aspect);
    old?.dispose?.();
  }, () => {});
}

// ---- text with subscripts ---------------------------------------------------
const SUB_SCALE = 0.64;        // subscript glyph size, as a fraction of the main size
const SUB_DROP = 0.28;         // how far below the main baseline the subscript sits, in main-size units

function measure(ctx, g, px, weight) {
  ctx.font = `${weight} ${g.sub ? Math.round(px * SUB_SCALE) : px}px ${style.font}`;
  return ctx.measureText(g.t).width;
}

// draw the segments left to right from (x, y); `baseline` 'middle' (labels) or 'top' (text)
function drawSegments(ctx, segs, x, y, px, weight, baseline = 'middle') {
  for (const g of segs) {
    const size = g.sub ? Math.round(px * SUB_SCALE) : px;
    ctx.font = `${weight} ${size}px ${style.font}`;
    const dy = g.sub ? px * (baseline === 'top' ? SUB_DROP + (1 - SUB_SCALE) * 0.55 : SUB_DROP) : 0;
    ctx.fillText(g.t, x, y + dy);
    x += ctx.measureText(g.t).width;
  }
}
