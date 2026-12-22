// Where a clip is fetched from, in order (docs/cloudflare/plan.md). Pure, so node can test it.
//
//   1. the CDN (a Cloudflare R2 bucket behind one base address), if one is set:
//      headmatter `videos.cdn`, else VITE_VIDEO_CDN at build time. The key mirrors
//      the GitHub release: <cdn>/<repo name>/<release tag>/<file>, so
//      https://github.com/<owner>/<repo>/releases/download/<tag>/<file>
//      becomes <cdn>/<repo>/<tag>/<file> (cdnFromRelease).
//   2. the GitHub release, as long as the repository is public; `videos.github: false`
//      or VITE_VIDEO_GITHUB=0 drops it (a private repo's release answers with a login).
//   then the same two for the shared clip library, and the local copies last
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

export function githubOn(cfg, env) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  const e = env && typeof env === 'object' ? env : {};
  if (c.github === false) return false;
  return e.VITE_VIDEO_GITHUB !== '0' && e.VITE_VIDEO_GITHUB !== 'false';
}

// The remote bases for one release, in the order they are tried.
export function remoteBases(repo, tag, { cdn = '', github = true } = {}) {
  return [cdnUrl(cdn, repo, tag), github ? releaseUrl(repo, tag) : ''].filter(Boolean);
}

// The whole chain for one clip. `own`/`shared`: { repo, tag } (shared may be null);
// `fallback`: the player's explicit URL for the own-release step (it replaces both of its tiers).
export function clipChain(src, { own, shared, cdn = '', github = true, fallback = '', locals = [], localFirst = false } = {}) {
  const ownBases = own ? remoteBases(own.repo, own.tag, { cdn, github }) : [];
  const sharedBases = shared ? remoteBases(shared.repo, shared.tag, { cdn, github }) : [];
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
