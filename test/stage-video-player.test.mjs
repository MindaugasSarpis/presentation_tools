// <StageVideoPlayer>: the addon's player under a second name (components/StageVideoPlayer.vue), for a deck whose
// own components/VideoPlayer.vue shadows the addon's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('StageVideoPlayer is the addon\'s own player, by a relative path, with everything passed through', () => {
  const src = read('../components/StageVideoPlayer.vue');
  // the addon's file, not whatever a deck registers as VideoPlayer
  assert.match(src, /import VideoPlayer from '\.\/VideoPlayer\.vue'/);
  assert.doesNotMatch(src, /resolveComponent|from '@slidev\/client'/, 'no lookup by name');
  // nothing declared: every prop, attribute and listener goes through as written, once
  assert.doesNotMatch(src, /defineProps|defineEmits/);
  assert.match(src, /defineOptions\(\{ inheritAttrs: false \}\)/);
  assert.match(src, /<VideoPlayer ref="inner" v-bind="\$attrs">/);
  // every slot, with its scope
  assert.match(src, /<template v-for="\(_, name\) in \$slots" #\[name\]="scope"><slot :name="name" v-bind="scope \|\| \{\}" \/><\/template>/);
  // what the inner player exposes reads through the ref
  assert.match(src, /defineExpose\(new Proxy\(\{\}, \{\n\s+get: \(_, k\) => inner\.value\?\.\[k\],\n\s+has: \(_, k\) => !!inner\.value && k in inner\.value,/);
});

test('StageVideoPlayer: the expose proxy reads the inner player as it is now', () => {
  // the same handler as the component's, over a stand-in ref
  const inner = { value: null };
  const exposed = new Proxy({}, { get: (_, k) => inner.value?.[k], has: (_, k) => !!inner.value && k in inner.value });
  assert.equal(exposed.seek, undefined);
  assert.equal('seek' in exposed, false, 'before the player mounts: nothing');
  const seek = () => 'sought';
  inner.value = { seek };
  assert.equal(exposed.seek(), 'sought');
  assert.equal('seek' in exposed, true);
});

test('the marks the stage and the cues find a clip by stay on the player\'s root, whichever name mounts it', () => {
  // StageVideoPlayer renders VideoPlayer itself, so these are its marks too
  const player = read('../components/VideoPlayer.vue');
  assert.match(player, /class="video-player" :data-video-fit="effFit"/);
  assert.match(player, /Symbol\.for\('slidev-stage\/clip-players'\)/, 'the clip keys\' slot');
});

test('StageVideoPlayer compiles', async (t) => {
  const { readdirSync, existsSync } = await import('node:fs');
  const { createRequire } = await import('node:module');
  const store = new URL('../node_modules/.pnpm/', import.meta.url);
  const hit = existsSync(store) ? readdirSync(store).filter((d) => d.startsWith('@vue+compiler-sfc@')).sort().pop() : null;
  if (!hit) { t.skip('@vue/compiler-sfc not installed'); return; }
  const pkg = new URL(`../node_modules/.pnpm/${hit}/node_modules/@vue/compiler-sfc/package.json`, import.meta.url);
  const sfc = createRequire(pkg)(new URL('.', pkg).pathname);
  const f = 'StageVideoPlayer.vue';
  const { descriptor, errors } = sfc.parse(read(`../components/${f}`), { filename: f });
  assert.deepEqual(errors, []);
  const script = sfc.compileScript(descriptor, { id: 'svp', inlineTemplate: false });
  const tpl = sfc.compileTemplate({ id: 'svp', filename: f, source: descriptor.template.content, compilerOptions: { bindingMetadata: script.bindings } });
  assert.deepEqual(tpl.errors, []);
  assert.match(script.content, /inheritAttrs: false/);
});
