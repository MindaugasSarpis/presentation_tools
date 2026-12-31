// `credit` on the player (components/VideoPlayer.vue): one small line naming who made the clip, at the lower left of
// the picture (the CERN course's own player had it; the course takes the addon's player instead). The player's own
// template is rendered here (Vue's server renderer, over a stand-in for its script's state), so what is asserted is
// what the template draws: the line with the prop, nothing at all without it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// vue (its full build, with the template compiler) and its server renderer, from the pnpm store
function loadVue() {
  const store = new URL('../node_modules/.pnpm/', import.meta.url);
  const hit = existsSync(store) ? readdirSync(store).filter((d) => /^vue@\d/.test(d)).sort().pop() : null;
  if (!hit) return null;
  const pkg = new URL(`../node_modules/.pnpm/${hit}/node_modules/vue/package.json`, import.meta.url);
  const req = createRequire(pkg);
  const vue = req('vue');
  const sfc = req('vue/compiler-sfc');
  return { vue, sfc, ssr: req('vue/server-renderer') };
}
const V = loadVue();
const skip = V ? false : 'vue not installed';

function template(file) {
  const { descriptor, errors } = V.sfc.parse(read(`../components/${file}`), { filename: file });
  assert.deepEqual(errors, []);
  return descriptor.template.content;
}

// what the player's script hands its template, for a live player whose clip is up
const NOOP = () => {};
const LIVE = {
  isLive: true, posterSrc: '', effFit: 'cover', effTransition: 'cut', instant: false, revealed: true, status: 'ready',
  src: 'a.mp4', loop: false, showControls: false, attached: true, autoplay: true, gated: false,
  currentSrc: '/videos/a.mp4', mimeType: 'video/mp4', volumeBadge: null, picAspect: 16 / 9, credit: '',
  onPointerGone: NOOP, onLoaded: NOOP, onProgress: NOOP, checkBuffer: NOOP, onSuspend: NOOP, onBroke: NOOP,
  onEnded: NOOP, onError: NOOP, onVideoClick: NOOP, onVideoTouch: NOOP,
};
async function draw(state, tpl = template('VideoPlayer.vue')) {
  const render = V.vue.compile(tpl);
  const app = V.vue.createSSRApp({ render, data: () => ({ ...LIVE, ...state }) });
  app.config.warnHandler = (msg) => { throw new Error(msg); };
  return V.ssr.renderToString(app);
}
const creditLine = (html) => html.match(/<div class="(video-credit(?: [\w-]+)*)"([^>]*)>([^<]*)<\/div>/);
// up with the picture (the class its opacity follows), and not put away for the control bar (v-show)
const up = (html) => { const m = creditLine(html); return !!m && m[1].split(' ').includes('video-credit-up'); };
const barFree = (html) => { const m = creditLine(html); return !!m && !/display:\s*none/.test(m[2]); };
const shown = (html) => up(html) && barFree(html);

test('credit: the line is drawn with the prop, inside the player, over the clip', { skip }, async () => {
  const credit = 'Branch Education, ‘The $200M Machine that Prints Microchips’ (30 August 2025), excerpt';
  const html = await draw({ credit });
  const m = creditLine(html);
  assert.ok(m, 'the line is there');
  assert.equal(m[3], credit);
  assert.ok(shown(html));
  // after the <video>, in its own frame that takes no pointer (the CSS below)
  assert.ok(html.indexOf('class="video-credit-frame"') > html.indexOf('</video>'));
});

test('credit: without the prop the player draws exactly as before (no element for it)', { skip }, async () => {
  const full = template('VideoPlayer.vue');
  // the template as it was before `credit`: the block taken out
  const before = full.replace(/\n\s*<div v-if="credit"[\s\S]*?\n {6}<\/div>\n {4}<\/div>/, '');
  assert.notEqual(before, full, 'the credit block was found');
  assert.doesNotMatch(before, /credit/);
  const anchors = (h) => (h.match(/<!--v-if-->/g) || []).length;
  for (const state of [{}, { status: 'loading' }, { effFit: 'contain' }, { isLive: false }, { volumeBadge: 40 }]) {
    const now = await draw({ ...state, credit: '' });
    const then = await draw({ ...state, credit: '' }, before);
    assert.doesNotMatch(now, /video-credit/);
    // the one difference: Vue's empty anchor for the v-if, on a live player (a comment node, no box)
    assert.equal(now.replace(/<!--v-if-->/g, ''), then.replace(/<!--v-if-->/g, ''), JSON.stringify(state));
    assert.equal(anchors(now) - anchors(then), state.isLive === false ? 0 : 1);
  }
});

test('credit: hidden while the clip\'s own picture is not up, and while the control bar shows', { skip }, async () => {
  const credit = 'CERN';
  assert.ok(shown(await draw({ credit })));
  for (const status of ['idle', 'loading', 'error']) assert.equal(shown(await draw({ credit, status })), false, status);
  for (const status of ['idle', 'loading', 'error']) assert.ok(barFree(await draw({ credit, status })), `${status}: by its opacity, not v-show`);
  assert.equal(shown(await draw({ credit, revealed: false, effTransition: 'fade' })), false, 'a fade or dust still arriving');
  // the bar: put away at once (v-show), whatever the picture does
  const bar = await draw({ credit, showControls: true });
  assert.ok(up(bar) && !barFree(bar), 'the bar takes the strip');
  // print, export, the overview: the poster or the placeholder, never the line
  for (const posterSrc of ['', '/video-frames/a.jpg']) {
    assert.doesNotMatch(await draw({ credit, isLive: false, posterSrc }), /video-credit/, `placeholder ${posterSrc || 'icon'}`);
  }
});

test('credit: under fit contain the line sits on the letterboxed picture, sized from the clip\'s aspect', { skip }, async () => {
  const credit = 'CERN';
  const cover = await draw({ credit });
  assert.doesNotMatch(cover, /video-credit-contain|--video-credit-ar/, 'cover: the picture is the frame');
  const contain = await draw({ credit, effFit: 'contain', picAspect: 4 / 3 });
  assert.match(contain, /class="video-credit-frame video-credit-contain" style="--video-credit-ar:1\.333/);
  // no frame yet (no aspect): the frame itself, as under cover
  assert.doesNotMatch(await draw({ credit, effFit: 'contain', picAspect: 0 }), /video-credit-contain/);
});

test('credit: the text is text (no markup from the prop), with any characters', { skip }, async () => {
  const credit = 'Cinémathèque — © CERN, „Didysis hadronų priešpriešinių srautų greitintuvas“ <b>x</b> & "q"';
  const m = creditLine(await draw({ credit }));
  assert.ok(m);
  assert.equal(m[3], 'Cinémathèque — © CERN, „Didysis hadronų priešpriešinių srautų greitintuvas“ &lt;b&gt;x&lt;/b&gt; &amp; &quot;q&quot;');
});

test('credit: the prop, the state it reads and its CSS', () => {
  const src = read('../components/VideoPlayer.vue');
  assert.match(src, /credit: {3}\{ type: String, default: '' \},/);
  // the clip's aspect, from its first frame
  assert.match(src, /picAspect\.value = v\?\.videoWidth > 0 && v\.videoHeight > 0 \? v\.videoWidth \/ v\.videoHeight : 0/);
  const css = src.slice(src.indexOf('<style scoped>'));
  const rule = (sel) => css.match(new RegExp(`\\n${sel.replace(/[.*]/g, (c) => `\\${c}`)} \\{([^}]*)\\}`))?.[1] || '';
  // the course's look: lower left, small, on a dark strip; nothing takes a pointer
  const line = rule('.video-credit');
  for (const d of ['position: absolute;', 'left: 1rem;', 'bottom: 0.7rem;', 'max-width: 75%;', 'padding: 0.15rem 0.5rem;',
    'border-radius: 4px;', 'background: rgba(5, 5, 7, 0.62);', 'font-size: 0.72rem;', 'line-height: 1.3;', 'pointer-events: none;']) {
    assert.ok(line.includes(d), `.video-credit ${d}`);
  }
  assert.ok(line.includes('opacity: 0;'), 'down until the picture is up');
  assert.match(rule('.video-credit.video-credit-up'), /opacity: 1;/);
  // the picture's own timings: 0.45 s on a fade or dust (FADE_MS), 0.2 s under a sheet; none on a cut
  const dissolve = (sel) => css.match(new RegExp(`${sel.replace(/[.]/g, '\\.')} \\{\\s*transition: ([^;]+);`))?.[1];
  assert.equal(dissolve('.video-player.video-fade video,\n.video-player.video-dust video'), 'opacity 0.45s ease');
  assert.equal(dissolve('.video-player.video-fade .video-credit,\n.video-player.video-dust .video-credit'), 'opacity 0.45s ease');
  assert.equal(dissolve('.video-player.video-instant video'), 'opacity 0.2s linear');
  assert.equal(dissolve('.video-player.video-instant .video-credit'), 'opacity 0.2s linear');
  assert.match(rule('.video-credit-frame'), /inset: 0;[\s\S]*pointer-events: none;[\s\S]*container-type: size;/);
  assert.match(rule('.video-credit-contain .video-credit-picture'), /width: min\(100cqw, 100cqh \* var\(--video-credit-ar\)\);\s*height: min\(100cqh, 100cqw \/ var\(--video-credit-ar\)\);/);
});

test('credit: <StageVideoPlayer credit="…"> reaches the inner player\'s declared prop', { skip }, async () => {
  // StageVideoPlayer's own template over a stand-in VideoPlayer that declares `credit`, as the real one does
  const tpl = template('StageVideoPlayer.vue');
  const seen = [];
  const Inner = { props: { src: String, credit: { type: String, default: '' } }, inheritAttrs: true, render() { seen.push({ credit: this.credit, attrs: { ...this.$attrs } }); return V.vue.h('div', { class: 'video-player' }, this.credit); } };
  const Outer = { inheritAttrs: false, components: { VideoPlayer: Inner }, render: V.vue.compile(tpl) };
  const app = V.vue.createSSRApp({ components: { StageVideoPlayer: Outer }, render: () => V.vue.h(Outer, { src: 'a.mp4', credit: 'CERN / ATLAS' }) });
  const html = await V.ssr.renderToString(app);
  assert.equal(seen.at(-1).credit, 'CERN / ATLAS', 'a prop on the inner player, not an attribute left over');
  assert.equal('credit' in seen.at(-1).attrs, false);
  assert.match(html, /CERN \/ ATLAS/);
});
