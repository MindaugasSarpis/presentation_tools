// World labels and text (stage/labels.js) are drawn to a canvas once. Drawn before the deck's
// web font is in, they were in the fallback face for the rest of the talk: LPPM's slide 11
// (16 Dec 2026) drew its three names at weight 600 before any Space Grotesk face had loaded
// and kept them so. The library's hex-board fixed the same thing in 1.0.1. A label or a text
// drawn while its face is not in is drawn again once document.fonts has it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// A canvas whose text is as wide as the face it is drawn in: the fallback narrower than the web font.
function fakeCanvas(fonts) {
  const c = {
    width: 0, height: 0, draws: [],
    getContext: () => ctx,
  };
  const ctx = {
    font: '', fillStyle: '', textBaseline: '',
    measureText: (t) => ({ width: t.length * (fonts.isIn(ctx.font) ? 30 : 20) }),
    fillText: (t) => c.draws.push({ t, font: ctx.font, face: fonts.isIn(ctx.font) ? 'web' : 'fallback' }),
  };
  return c;
}
function fakeDocument({ loaded = false, checkThrows = false } = {}) {
  let resolve;
  const fonts = {
    loaded, checks: 0, loads: [],
    isIn: (font) => fonts.loaded || !/Space Grotesk/.test(font),
    check: (font) => { fonts.checks++; if (checkThrows) throw new Error('SyntaxError'); return fonts.isIn(font); },
    load: (font, text) => { fonts.loads.push({ font, text }); return new Promise((r) => { resolve = r; }); },
    arrive: () => { fonts.loaded = true; resolve?.([{}]); },
  };
  const canvases = [];
  return { fonts, canvases, createElement: () => { const c = fakeCanvas(fonts); canvases.push(c); return c; } };
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const { makeLabel, makeText } = await import('../stage/labels.js');

for (const [name, make] of [['makeLabel', (t) => makeLabel(t, { weight: 600 })], ['makeText', (t) => makeText(t, { weight: 500 })]]) {
  test(`${name}: drawn before the face is in, it is drawn again in the face once document.fonts has it`, async () => {
    const doc = fakeDocument(); globalThis.document = doc;
    const s = make('Vilnius');
    const first = s.material.map, w0 = s.scale.x / s.scale.y;
    assert.ok(doc.canvases[0].draws.every((d) => d.face === 'fallback'));
    // the face asked for, with the label's own characters (a face's unicode-range decides which file)
    assert.equal(doc.fonts.loads.length, 1);
    assert.match(doc.fonts.loads[0].font, /Space Grotesk/);
    assert.match(doc.fonts.loads[0].font, name === 'makeLabel' ? /^600 / : /^500 /);
    assert.ok(doc.fonts.loads[0].text.includes('V'));
    doc.fonts.arrive(); await tick();
    // a new canvas and texture (a texture keeps the size it was first sent to the GPU at), the old one let go
    const now = s.material.map;
    assert.notEqual(now, first);
    assert.ok(now.image.draws.length > 0 && now.image.draws.every((d) => d.face === 'web'));
    assert.ok(now.version > 0, 'the new texture is sent');
    // the sprite keeps the text's proportions in the new face (the web face is wider)
    assert.ok(s.scale.x / s.scale.y > w0 * 1.2, `${s.scale.x / s.scale.y} vs ${w0}`);
    assert.equal(s.scale.y, name === 'makeLabel' ? 0.6 : 0.5 * 1.3);
    delete globalThis.document;
  });

  test(`${name}: a face already in is drawn once, nothing waited on`, async () => {
    const doc = fakeDocument({ loaded: true }); globalThis.document = doc;
    const s = make('LHCb');
    const first = s.material.map;
    assert.equal(doc.fonts.loads.length, 0);
    await tick();
    assert.equal(s.material.map, first);
    assert.ok(first.image.draws.every((d) => d.face === 'web'));
    delete globalThis.document;
  });
}

test('a label disposed before its face came is not drawn again', async () => {
  const doc = fakeDocument(); globalThis.document = doc;
  const s = makeLabel('Λb');
  const first = s.material.map;
  // as the stage lets a station go (stage/builders.js): the map, then the material
  first.dispose(); s.material.dispose();
  doc.fonts.arrive(); await tick();
  assert.equal(s.material.map, first);
  delete globalThis.document;
});

test('no document.fonts (an old browser), or a check that throws: drawn once, no error', async () => {
  globalThis.document = { createElement: () => fakeCanvas({ isIn: () => true }) };
  assert.doesNotThrow(() => makeLabel('x'));
  const doc = fakeDocument({ checkThrows: true }); globalThis.document = doc;
  assert.doesNotThrow(() => makeText('y'));
  await tick();
  delete globalThis.document;
});

// Every text-to-canvas path in the stage goes through labels.js (the guard on the rest: a new one
// with its own `ctx.font =` or fillText must wait for its face too).
test('labels.js is the stage’s only text drawn to a canvas', () => {
  const root = new URL('../', import.meta.url);
  const files = [];
  const walk = (dir) => {
    for (const d of readdirSync(new URL(dir, root), { withFileTypes: true })) {
      const p = dir + d.name;
      if (d.isDirectory()) { if (!['node_modules', 'test', 'example', 'example-lhcb', 'dist', 'bin', 'scripts'].includes(d.name)) walk(p + '/'); }
      else if (/\.(js|mjs|ts|vue)$/.test(d.name)) files.push(p);
    }
  };
  walk('');
  const drawing = files.filter((f) => /\bfillText\(|\bstrokeText\(|\.font\s*=\s*[`'"]/.test(readFileSync(new URL(f, root), 'utf8')));
  // the HUD's overlays (modes.js, master-sound.js) style DOM elements' `font`, not a canvas
  assert.deepEqual(drawing.filter((f) => !/^stage\/(modes|master-sound)\.js$/.test(f)), ['stage/labels.js']);
});
