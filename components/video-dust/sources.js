// Where a clip is fetched from, in order (docs/cloudflare/plan.md). Pure, so node can test it.
//
//   1. the CDN (a Cloudflare R2 bucket behind one base address), if one is set:
//      headmatter `videos.cdn`, else VITE_VIDEO_CDN at build time. The key mirrors
//      the GitHub release: <cdn>/<repo name>/<release tag>/<file>, so
//      https://github.com/<owner>/<repo>/releases/download/<tag>/<file>
//      becomes <cdn>/<repo>/<tag>/<file> (cdnFromRelease).
//   2. the GitHub release, as long as the repository is public; `videos.github: false`
//      or VITE_VIDEO_GITHUB=0 drops it for the deck's own repo (a release that no longer
//      answers);
//   then the same two for the shared clip library (its repo stays public: its release is
//   dropped only by `videos.sharedGithub: false` or VITE_VIDEO_SHARED_GITHUB=0), and the local copies last
//   (first in dev or with VITE_VIDEOS_LOCAL_FIRST=1: a talk played offline from the laptop).

export const releaseUrl = (repo, tag) => (repo && tag ? `https://github.com/${repo}/releases/download/${tag}` : '');

export function cdnUrl(cdn, repo, tag) {
  if (!cdn || !repo || !tag) return '';
  const name = String(repo).split('/').pop();
  return `${String(cdn).replace(/\/+$/, '')}/${name}/${tag}`;
}

// https://github.com/<owner>/<repo>/releases/download/<tag>[/<file>] -> <cdn>/<repo>/<tag>[/<file>]; '' when not one
export function cdnFromRelease(url, cdn) {
  const m = /^https:\/\/github\.com\/[^/]+\/([^/]+)\/releases\/download\/(.+)$/.exec(String(url || ''));
  if (!m || !cdn) return '';
  return `${String(cdn).replace(/\/+$/, '')}/${m[1]}/${m[2]}`;
}

// the base address: headmatter beats env; `cdn: false` in headmatter turns it off for one deck
export function cdnBase(cfg, env) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  const e = env && typeof env === 'object' ? env : {};
  if (c.cdn === false || c.cdn === '') return '';
  const v = typeof c.cdn === 'string' ? c.cdn : (e.VITE_VIDEO_CDN || '');
  const s = String(v).trim().replace(/\/+$/, '');
  return /^https?:\/\//.test(s) ? s : '';
}

const off = (v) => v === false || v === 0 || ['0', 'false', 'no', 'off'].includes(String(v ?? '').trim().toLowerCase());

// the deck's own release: on unless `videos.github: false` or VITE_VIDEO_GITHUB=0
export function githubOn(cfg, env) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  const e = env && typeof env === 'object' ? env : {};
  return !off(c.github) && !off(e.VITE_VIDEO_GITHUB);
}

// the shared library's release: on unless `videos.sharedGithub: false` or VITE_VIDEO_SHARED_GITHUB=0
export function sharedGithubOn(cfg, env) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  const e = env && typeof env === 'object' ? env : {};
  return !off(c.sharedGithub) && !off(e.VITE_VIDEO_SHARED_GITHUB);
}

// The remote bases for one release, in the order they are tried.
export function remoteBases(repo, tag, { cdn = '', github = true } = {}) {
  return [cdnUrl(cdn, repo, tag), github ? releaseUrl(repo, tag) : ''].filter(Boolean);
}

// The whole chain for one clip. `own`/`shared`: { repo, tag } (shared may be null);
// `fallback`: the player's explicit URL for the own-release step (it replaces both of its tiers).
export function clipChain(src, { own, shared, cdn = '', github = true, sharedGithub = true, fallback = '', locals = [], localFirst = false } = {}) {
  const ownBases = own ? remoteBases(own.repo, own.tag, { cdn, github }) : [];
  const sharedBases = shared ? remoteBases(shared.repo, shared.tag, { cdn, github: sharedGithub }) : [];
  const remotes = [
    ...(fallback ? [fallback] : ownBases.map((b) => `${b}/${src}`)),
    ...sharedBases.map((b) => `${b}/${src}`),
  ];
  const chain = (localFirst ? [...locals, ...remotes] : [...remotes, ...locals]).filter(Boolean);
  return chain.filter((url, i) => chain.indexOf(url) === i);
}

// A source on the CDN is fetched with CORS (crossorigin="anonymous"), so the 3D scenes and the
// dust can read its frames; GitHub's release sends no CORS header, so it is fetched without.
export const isCdnUrl = (url, cdn) => !!cdn && typeof url === 'string' && url.startsWith(`${cdn}/`);

// (review 2) A CDN that accepts the connection and never answers gives no error: the element stays
// at readyState 0 for as long as the OS keeps the socket. A CDN source that is not the last of its
// chain, which the browser is fetching (NETWORK_LOADING) with no metadata and nothing received for
// HANG_MS, has hung: the player moves on to the next one. Only the CDN is watched, so a slow release
// waits as it did before.
export const HANG_MS = 6000;
export function sourceHung({ url, cdn, last, readyState, networkState, quietMs, hangMs = HANG_MS } = {}) {
  if (last || !isCdnUrl(url, cdn)) return false;
  return readyState === 0 && networkState === 2 && quietMs >= hangMs;
}

// (second review 2) whether no remote URL comes after chain[i]: the rest are the deck's own copies, which a
// deployed deck may not have. A CDN source with nothing remote after it is never skipped by the watchdog.
export function noRemoteAfter(chain, i) {
  return !(Array.isArray(chain) ? chain : []).slice(i + 1).some((u) => /^https?:\/\//.test(String(u)));
}

// (third look A) whether the watchdog may not leave chain[i]: nothing remote comes after it, or it is the deck's
// own CDN tier while its own release is off. Then what follows is the shared library's tiers (an own clip
// is not there: each would answer 404) and the deck's own copies, which a deploy may not have. A real error
// (a 404 from the CDN) still moves on through the player's error path.
export function watchLast(chain, i, { cdn = '', own = null, github = true } = {}) {
  if (noRemoteAfter(chain, i)) return true;
  if (github || !own || !cdn) return false;
  const ownBase = cdnUrl(cdn, own.repo, own.tag);
  return !!ownBase && String(chain?.[i] || '').startsWith(`${ownBase}/`);
}
