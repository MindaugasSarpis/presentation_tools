// A deck's public file as the page loads it: decks write public paths from the root (`/figures/x.jpg`, as Slidev's own
// docs do) or relative to it (`figures/x.jpg`); built under a base they live below it: `/` in dev, `/<repo>/<talk>/` on
// GitHub Pages, `./` in the venue zip (opened over file://, where the zip's shim serves `./…` from the deck's folder).
// A path that already carries the base, a full URL (any scheme: https, blob, data) and `//host/…` are left as they are.
// (components/video-dust/bus.js assetUrl is the videos addon's same rule for root paths.)
export function publicUrl(p, base = '/') {
  if (typeof p !== 'string' || /^[a-z][a-z0-9+.-]*:/i.test(p) || p.startsWith('//')) return p;
  const b = String(base || '/').replace(/\/?$/, '/');
  if (!p.startsWith('/')) return b + p;
  return b === '/' || p.startsWith(b) ? p : b + p.slice(1);
}
