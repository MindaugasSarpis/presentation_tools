import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cdnUrl, cdnFromRelease, cdnBase, githubOn, clipChain, isCdnUrl, releaseUrl, sourceHung, HANG_MS, noRemoteAfter } from '../components/video-dust/sources.js';

const own = { repo: 'MindaugasSarpis/cern_outreach_talks', tag: 'videos-2026-11-18-tokyo' };
const shared = { repo: 'MindaugasSarpis/slidev-videos', tag: 'videos-shared' };
const CDN = 'https://media.example.org';

test('the key mirrors the release: <cdn>/<repo name>/<tag>', () => {
  assert.equal(cdnUrl(CDN + '/', own.repo, own.tag), `${CDN}/cern_outreach_talks/videos-2026-11-18-tokyo`);
  assert.equal(cdnUrl('', own.repo, own.tag), '');
  assert.equal(cdnFromRelease(`${releaseUrl(own.repo, own.tag)}/globe.mp4`, CDN), `${CDN}/cern_outreach_talks/videos-2026-11-18-tokyo/globe.mp4`);
  assert.equal(cdnFromRelease('https://example.org/x.mp4', CDN), '');
});

test('the base: headmatter beats env, false turns it off, junk is ignored', () => {
  assert.equal(cdnBase({}, { VITE_VIDEO_CDN: CDN + '/' }), CDN);
  assert.equal(cdnBase({ cdn: 'https://h.example.org' }, { VITE_VIDEO_CDN: CDN }), 'https://h.example.org');
  assert.equal(cdnBase({ cdn: false }, { VITE_VIDEO_CDN: CDN }), '');
  assert.equal(cdnBase({}, { VITE_VIDEO_CDN: 'media.example.org' }), '');
  assert.equal(cdnBase(undefined, undefined), '');
  assert.equal(githubOn({}, {}), true);
  assert.equal(githubOn({ github: false }, {}), false);
  assert.equal(githubOn({}, { VITE_VIDEO_GITHUB: '0' }), false);
});

test('without a CDN the chain is what it was: release, shared release, locals', () => {
  assert.deepEqual(clipChain('a.mp4', { own, shared, locals: ['/videos/a.mp4'] }), [
    `${releaseUrl(own.repo, own.tag)}/a.mp4`, `${releaseUrl(shared.repo, shared.tag)}/a.mp4`, '/videos/a.mp4']);
});

test('with a CDN: CDN, release, shared CDN, shared release, locals; offline builds local first', () => {
  const c = clipChain('a.mp4', { own, shared, cdn: CDN, locals: ['/videos/a.mp4'] });
  assert.deepEqual(c, [
    `${CDN}/cern_outreach_talks/videos-2026-11-18-tokyo/a.mp4`, `${releaseUrl(own.repo, own.tag)}/a.mp4`,
    `${CDN}/slidev-videos/videos-shared/a.mp4`, `${releaseUrl(shared.repo, shared.tag)}/a.mp4`, '/videos/a.mp4']);
  assert.equal(clipChain('a.mp4', { own, cdn: CDN, locals: ['/videos/a.mp4'], localFirst: true })[0], '/videos/a.mp4');
  assert.deepEqual(clipChain('a.mp4', { own, cdn: CDN, github: false, locals: ['/v/a.mp4'] }), [`${CDN}/cern_outreach_talks/videos-2026-11-18-tokyo/a.mp4`, '/v/a.mp4']);
  // (review 4) github off drops the deck's own release only: the shared library's repo stays public
  assert.deepEqual(clipChain('a.mp4', { own, shared, cdn: CDN, github: false, locals: ['/v/a.mp4'] }), [
    `${CDN}/cern_outreach_talks/videos-2026-11-18-tokyo/a.mp4`,
    `${CDN}/slidev-videos/videos-shared/a.mp4`, `${releaseUrl(shared.repo, shared.tag)}/a.mp4`, '/v/a.mp4']);
  assert.deepEqual(clipChain('a.mp4', { own, shared, github: false, locals: ['/v/a.mp4'] }), [
    `${releaseUrl(shared.repo, shared.tag)}/a.mp4`, '/v/a.mp4']);
  // … unless the library's own switch is off too
  assert.deepEqual(clipChain('a.mp4', { own, shared, cdn: CDN, github: false, sharedGithub: false, locals: [] }), [
    `${CDN}/cern_outreach_talks/videos-2026-11-18-tokyo/a.mp4`, `${CDN}/slidev-videos/videos-shared/a.mp4`]);
  assert.deepEqual(clipChain('a.mp4', { own, cdn: CDN, fallback: 'https://x.example.org/a.mp4' }), ['https://x.example.org/a.mp4']);
});

test('CORS only for the CDN', () => {
  assert.equal(isCdnUrl(`${CDN}/r/t/a.mp4`, CDN), true);
  assert.equal(isCdnUrl(`${releaseUrl(own.repo, own.tag)}/a.mp4`, CDN), false);
  assert.equal(isCdnUrl(`${CDN}/a.mp4`, ''), false);
});

test('(review 2) the watchdog: a CDN source that hangs moves on; a slow release does not', () => {
  const hung = { url: `${CDN}/r/t/a.mp4`, cdn: CDN, last: false, readyState: 0, networkState: 2, quietMs: HANG_MS };
  assert.equal(sourceHung(hung), true);
  assert.equal(sourceHung({ ...hung, quietMs: HANG_MS - 1 }), false);
  assert.equal(sourceHung({ ...hung, readyState: 1 }), false);
  assert.equal(sourceHung({ ...hung, networkState: 1 }), false);
  assert.equal(sourceHung({ ...hung, last: true }), false);
  assert.equal(sourceHung({ ...hung, url: `${releaseUrl(own.repo, own.tag)}/a.mp4` }), false);
  assert.equal(sourceHung({ ...hung, cdn: '' }), false);
});

test('(review 2) VideoPlayer runs the watchdog and passes a hung source on', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../components/VideoPlayer.vue', import.meta.url), 'utf8');
  assert.match(src, /sourceHung\(/);
  assert.match(src, /nextSource\(/);
});

test('(second review 2) the last remote is the one with no remote after it: a CDN before the local copy only is never skipped', () => {
  const c = `${CDN}/r/t/a.mp4`;
  assert.equal(noRemoteAfter([c, '/videos/a.mp4'], 0), true);
  assert.equal(noRemoteAfter([c, `${releaseUrl(own.repo, own.tag)}/a.mp4`, '/videos/a.mp4'], 0), false);
  assert.equal(noRemoteAfter(['./videos/a.mp4', c], 1), true);
  for (const v of ['0', 'false', 'FALSE', 'no', 'off']) assert.equal(githubOn({}, { VITE_VIDEO_GITHUB: v }), false, v);
  for (const v of [false, 'false', 0]) assert.equal(githubOn({ github: v }, {}), false, String(v));
});
