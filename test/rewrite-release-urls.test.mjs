import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rewrite } from '../docs/cloudflare/rewrite-release-urls.mjs';

// the template as v0.3.3 … rc.8 builds minify it (seen on the live pages, 23 Dec 2026): the player's dl(),
// the stage's plateRelease, and rc.8's inline one with the file name after it
const player = '(e,a)=>e?`https://github.com/${e}/releases/download/${a}`:""';
const stage = '(l,c)=>l&&c?`https://github.com/${l}/releases/download/${c}`:""';
const inline = '(s,r,e)=>s&&r?`https://github.com/${s}/releases/download/${r}/${e.src}`:""';
const fn = (src) => new Function(`return ${src}`)();

test('every template is swapped for valid JS giving <cdn>/<repo name>/<tag>', () => {
  const { out, n } = rewrite(`const ye=${player};const i=${stage};const c=${inline};`, { cdn: 'https://media.example.org' });
  assert.equal(n, 3);
  assert.doesNotMatch(out, /releases\/download\/\$\{/);
  assert.doesNotThrow(() => new Function(out));
  assert.equal(fn(rewrite(player, { cdn: 'https://media.example.org' }).out)('o/cern_outreach_talks', 'videos-x'),
    'https://media.example.org/cern_outreach_talks/videos-x');
  assert.equal(fn(rewrite(inline, { cdn: 'https://media.example.org' }).out)('o/talks', 't', { src: 'a.mp4' }),
    'https://media.example.org/talks/t/a.mp4');
});

test('--repos: listed repos go to the CDN, others keep GitHub; a second run changes nothing', () => {
  const { out } = rewrite(stage, { cdn: 'https://media.example.org/', repos: ['o/cern_outreach_talks'] });
  assert.equal(fn(out)('o/cern_outreach_talks', 't'), 'https://media.example.org/cern_outreach_talks/t');
  assert.equal(fn(out)('o/slidev-videos', 'videos-shared'), 'https://github.com/o/slidev-videos/releases/download/videos-shared');
  assert.equal(rewrite(out, { cdn: 'https://media.example.org' }).n, 0);
});
