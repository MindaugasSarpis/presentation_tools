// node --test test/   — the CSS kit's way out (CERN course, 31 Dec 2026: in a stage deck every rule of
// styles/index.css reached every slide, and the course's own slides got cards of 60ch, 20 px text, 42 px
// titles and another face). The kit's look of a slide's content skips a slide with `class: stage-plain`,
// and, under `stage: { kit: opt-in }`, every slide without `class: stage-kit`; the stage's own rules
// (the world showing through, the slide fading on a stop, reduced motion) reach every slide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { STAGE_KEYS } from '../stage/types.js';
import { checkStage, COLUMN_LAYOUTS } from '../bin/check.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const CSS = read('../styles/index.css');
const SCOPE = ':where(:not(.stage-plain, .stage-plain *, [data-stage-kit=opt-in] :not(.stage-kit, .stage-kit *)))';

// the rules of a stylesheet, those in @media blocks too, @keyframes left out → [{ media, selectors, props }]
function rules(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const walk = (t, media) => {
    let pre = 0;
    for (let k = 0; k < t.length; k++) {
      const c = t[k];
      if (c === ';' || c === '}') { pre = k + 1; continue; }
      if (c !== '{') continue;
      let d = 0, j = k;
      for (; j < t.length; j++) { if (t[j] === '{') d++; else if (t[j] === '}' && --d === 0) break; }
      const head = t.slice(pre, k).replace(/\s+/g, ' ').trim(), body = t.slice(k + 1, j);
      if (head.startsWith('@media')) walk(body, head);
      else if (!head.startsWith('@')) {
        out.push({ media, selectors: splitList(head), props: body.split(';').filter((x) => x.includes(':')).map((x) => x.split(':')[0].trim()) });
      }
      k = j; pre = j + 1;
    }
  };
  walk(text, '');
  return out;
}
// a selector list cut at its top-level commas (not those inside :where(…), :not(…))
function splitList(s) {
  const out = []; let d = 0, cur = '';
  for (const c of s) {
    if (c === '(') d++; else if (c === ')') d--;
    if (c === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

// The stage's own rules: what keeps the world showing through and the stage working on every slide, a
// theme's or not. Each reaches no content but its background, its fading and its motion.
const MACHINERY = new Set([
  'html[data-stage]',                                                   // the kit's custom properties
  'html[data-stage-look="broadcast"]',                                  // the broadcast look's
  'html[data-stage] .slidev-layout', 'html[data-stage] .slidev-layout.cover', 'html[data-stage] .slidev-layout.section',
  'html[data-stage] .slidev-layout.fact', 'html[data-stage] .slidev-layout.statement', 'html[data-stage] .slidev-layout.center-bkg',
  'html[data-stage] .slidev-page', 'html[data-stage] #slide-content', 'html[data-stage] #slideshow',
  'html[data-stage] .slidev-page .slidev-layout.cover',                 // transparent over the world
  'html[data-stage] .slidev-layout.cover::before', 'html[data-stage] .slidev-layout.cover .cover-bg',
  'html[data-stage] .slidev-layout.cover .vol-light', 'html[data-stage] .slidev-layout.cover .cover-accent',   // a theme's cover backdrop
  'html[data-stage] .slidev-page .slidev-layout', 'html[data-stage][data-space-stop="1"] .slidev-page .slidev-layout',   // gone on a stop
  'html[data-stage] .slidev-layout *',                                  // reduced motion and print: at the end at once
]);
const MACHINERY_PROPS = new Set(['background', 'background-image', 'display', 'opacity', 'transition', 'animation-duration', 'animation-delay', 'animation-iteration-count', 'animation-fill-mode']);
const machineryProp = (p) => p.startsWith('--') || MACHINERY_PROPS.has(p);
const keyed = (r) => r.selectors.every((s) => s.startsWith('html[data-stage'));
const bare = (s) => s.split(SCOPE).join('');
// the scope ends the selector's last compound, before a pseudo-element
const scoped = (s) => s.endsWith(SCOPE) || new RegExp(`${SCOPE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}::[\\w-]+$`).test(s);

test('every rule of the kit that styles a slide\'s content ends in the stage-plain / stage-kit scope', () => {
  const all = rules(CSS).filter(keyed);
  assert.ok(all.length > 60, `${all.length} rules`);
  const content = all.filter((r) => !(r.selectors.every((s) => MACHINERY.has(bare(s))) && r.props.every(machineryProp)));
  assert.ok(content.length > 50, `${content.length} content rules`);
  const loose = content.flatMap((r) => r.selectors.filter((s) => !scoped(s)));
  assert.deepEqual(loose, [], 'content selectors without the scope');
  // the scope only at the end of a selector, once, and nowhere else in a selector
  for (const r of content) for (const s of r.selectors) assert.equal(s.split(SCOPE).length, 2, s);
});

test('the stage\'s own rules reach every slide, and style nothing of its content', () => {
  const mach = rules(CSS).filter(keyed).filter((r) => r.selectors.every((s) => MACHINERY.has(bare(s))) && r.props.every(machineryProp));
  for (const r of mach) for (const s of r.selectors) assert.ok(!s.includes(SCOPE), `machinery scoped: ${s}`);
  // the transparent slides, the pages, the cover backdrop, the stop's fade, reduced motion, the two sets of properties
  const seen = new Set(mach.flatMap((r) => r.selectors));
  for (const s of MACHINERY) assert.ok(seen.has(s), `machinery rule missing: ${s}`);
  // a machinery selector carrying a content property is split out and scoped (the layouts' colour)
  const colour = rules(CSS).filter(keyed).find((r) => r.props.includes('color') && r.selectors.some((s) => bare(s) === 'html[data-stage] .slidev-layout.center-bkg'));
  assert.ok(colour && colour.selectors.every(scoped), 'the layouts\' colour is the kit\'s look');
  // the print rules (not keyed on the stage) stay as they were
  assert.ok(rules(CSS).filter((r) => !keyed(r)).every((r) => r.selectors.every((s) => !s.includes(SCOPE))));
});

test('a deck turns the kit to opt-in: Stage.vue marks <html>, the halo follows, the check knows the key', () => {
  assert.ok(STAGE_KEYS.includes('kit'));
  const stage = read('../components/Stage.vue');
  assert.match(stage, /if \(CFG\.kit === 'opt-in'\) html\.dataset\.stageKit = 'opt-in'/);
  assert.match(stage, /delete html\.dataset\.stageKit/);
  const halo = read('../components/StageHalo.vue');
  assert.match(halo, /el\.closest\('\.stage-plain'\)/);
  assert.match(halo, /optIn && !el\.closest\('\.stage-kit'\)/);
  // the class names are the README's
  const readme = read('../README.md');
  for (const w of ['class: stage-plain', 'class: stage-kit', 'kit: opt-in']) assert.ok(readme.includes(w), w);
});

// Slidev's two-cols and two-cols-header put `class:` on their columns and `layoutClass:` on the layout's root
// (@slidev/client layouts/two-cols.vue): the kit's class goes in layoutClass there, and the check says so.
// the installed Slidev's client, found from its CLI (the client is the CLI's dependency, not the addon's)
const CLIENT = dirname(createRequire(createRequire(import.meta.url).resolve('@slidev/cli/package.json')).resolve('@slidev/client/package.json'));
test('two-cols layouts take stage-plain / stage-kit as layoutClass; the check warns on class: alone', () => {
  const layouts = ['two-cols', 'two-cols-header'];
  assert.deepEqual(COLUMN_LAYOUTS, layouts);
  for (const l of layouts) {
    // the layouts as the installed Slidev writes them: the root binds layoutClass, the columns class
    const vue = readFileSync(join(CLIENT, 'layouts', `${l}.vue`), 'utf8');
    assert.match(vue, /class="slidev-layout[^"]*" :class="(props\.)?layoutClass"/, l);
    assert.match(vue, /class="col-left" :class="props\.class"/, l);
  }
  const space = { stations: [{ id: 's', pos: [0, 0, 0], look: { dist: 9 } }] };
  const deck = [
    '---\nstage:\n  space: data/space.json\n---\n# one',
    '---\nlayout: two-cols\nclass: stage-plain\n---\nL\n::right::\nR',                               // 2: warned
    '---\nlayout: two-cols-header\nclass: text-sm stage-kit\nlayoutClass: stage-kit\n---\nH',         // 3: right
    '---\nlayout: two-cols\nlayoutClass: stage-plain\n---\nL',                                         // 4: right
    '---\nlayout: default\nclass: stage-plain\n---\nx',                                               // 5: class reaches the root
    '---\nlayout: two-cols-header\nclass: stage-kit\n---\nH',                                          // 6: warned
  ].join('\n');
  const warned = checkStage({ space, deck }).issues.filter((p) => p.code === 'kit-class');
  assert.deepEqual(warned.map((p) => p.slide), [2, 6]);
  assert.match(warned[0].msg, /write layoutClass: stage-plain/);
  assert.match(warned[1].msg, /or its header: write layoutClass: stage-kit/);
  assert.ok(warned.every((p) => p.level === 'warning'));
  assert.match(read('../README.md'), /layoutClass: stage-plain/);
});

// The fallback plate (StagePlate, in the stage's layer, outside every slide) took its ground from the kit's
// `.plate` rule; under kit: opt-in that rule no longer reaches it, so the plate carries the same declarations.
test('the fallback plate has the ground the kit\'s .plate gave it, whatever stage.kit says', () => {
  const vue = read('../components/StagePlate.vue');
  assert.match(vue, /<div class="plate stage-fallback-plate" aria-hidden="true">/);
  const own = /<style>\s*(?:\/\*[\s\S]*?\*\/\s*)?([^{]+)\{([^}]*)\}\s*<\/style>/.exec(vue);
  assert.ok(own, 'an unscoped style block');
  assert.equal(own[1].trim(), 'html[data-stage] .plate.stage-fallback-plate');
  const kit = rules(CSS).find((r) => r.selectors.length === 1 && bare(r.selectors[0]) === 'html[data-stage] .plate');
  assert.ok(kit && scoped(kit.selectors[0]), 'the kit\'s .plate follows the slide');
  const decl = (body) => body.split(';').map((d) => d.trim().replace(/\s+/g, ' ')).filter(Boolean);
  const kitBody = /html\[data-stage\] \.plate:where\([^{]*\{([^}]*)\}/.exec(CSS)[1];
  assert.deepEqual(decl(own[2]), decl(kitBody));
  // (0,3,1) over the kit's (0,2,1): the kit's rule decides nothing of the plate, in a slide's scope or out of it
});
