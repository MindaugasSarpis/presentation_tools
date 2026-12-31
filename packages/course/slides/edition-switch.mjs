/**
 * edition-switch.mjs — step 5 of the plan (2026-12-22-course-2027-site-switch-plan.md):
 * which edition the front page `/` shows, and what the switch changes in the 2026 files.
 *
 * The field `front` of lectures/content/decks.json names the edition of `/`
 * (owner, 23 Dec 2026: the switch to 2027, and a line on the 2026 pages naming the
 * present course). With `front: 2027`, on top of the unchanged archive:
 *   /index.html          the 2027 list (a copy of /2027/index.html, its assets read from /2027/assets/)
 *   /2026/index.html     the 2026 front page of the archive, its assets read from /assets/, plus the line
 *   /all/index.html      the 2026 all-lectures page, plus the line
 *   /workbook/**.html    each 2026 workbook page, plus the line on top of its text
 * Everything else of the archive keeps its bytes. `expected2026()` gives, for each file
 * of the archive, the bytes it must have in the built site, so archive-2026.mjs verify
 * checks the changed files exactly as it checks the others. Setting `front` back to
 * 2026 undoes it all at the next deploy (nothing of the archive is moved).
 */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANIFEST, ROOT_PART, SITE as SITE_CFG } from './root.mjs';

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
export const SITE = manifest.site.url.replace(/\/$/, '');
export const BASE = new URL(SITE + '/').pathname.replace(/\/$/, ''); // /CERN_lessons_on_data_analysis
/** The edition on the front page: 2026 until the switch. */
// The frozen edition at the site's root (course.yml site.frozen, the part without `at`); none: nothing to switch.
export const OLD = ROOT_PART?.edition ? String(ROOT_PART.edition) : null;
export const FRONT = String(manifest.front || OLD || SITE_CFG.edition);
export const SWITCHED = !!OLD && FRONT !== OLD;
// decks.json `showPrevious` (the course, 31 Dec 2026): unset or false, the new edition's pages name no address of the
// old one (no line on its list, no old places on the workbook's A–Z page), and every old page keeps its address with
// <meta name="robots" content="noindex"> in its head; the old workbook's sitemap lists no page. `true`: the list links
// the old edition and the old files stand as they are. Off unless a course asks.
export const SHOW_OLD = manifest.showPrevious === true;
const HIDE_OLD = SWITCHED && !SHOW_OLD;

const shown = SITE.replace(/^https?:\/\//, '');
// the landing pages of 2026 (front page, all lectures): one more line under the hero's first line
// (the link styled inline as the footer's links: the archive's landing.css has no rule for it)
// The two lines are the course's words: course.yml site.switch.landingLine and .workbookLine, with {base} the site's
// folder, {front} the edition on the front page, {old} the frozen one, {shown} the site's address without https://.
const fill = (t) => String(t ?? '').replace(/\{(base|front|old|shown)\}/g, (a, k) => ({ base: BASE, front: FRONT, old: OLD, shown }[k]));
export const LANDING_LINE = fill(SITE_CFG.switch.landingLine);
// the workbook pages of 2026: mkdocs-material's own admonition, on top of the page text
const WORKBOOK_LINE = fill(SITE_CFG.switch.workbookLine);
if (SWITCHED && (!LANDING_LINE || !WORKBOOK_LINE)) throw new Error('edition-switch: decks.json `front` names a newer edition, but course.yml site.switch has no landingLine and workbookLine');
const ARTICLE = '<article class="md-content__inner md-typeset">';

const once = (s, marker, add, where) => {
  const i = s.indexOf(marker);
  if (i < 0 || s.indexOf(marker, i + 1) > -1) throw new Error(`edition-switch: "${marker}" not found exactly once in ${where}`);
  return s.slice(0, i + marker.length) + add + s.slice(i + marker.length);
};
const afterFirstSub = (html, where) => {
  const m = html.match(/<p class="sub">[^<]*<\/p>/);
  if (!m) throw new Error(`edition-switch: no <p class="sub"> in ${where}`);
  return html.replace(m[0], m[0] + '\n      ' + LANDING_LINE);
};

// a hidden old page: out of search engines' indexes, its text unchanged; a page that has a robots line already keeps
// its own
const NOINDEX = '\n<meta name="robots" content="noindex">';
const noindex = (s, where) => (!HIDE_OLD || /<meta name="robots"/.test(s) ? s : once(s, '<head>', NOINDEX, where));
// the hidden old workbook's sitemap: the file stays, it lists no page
const EMPTY_SITEMAP = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>\n';

/** A page of a frozen folder hidden with the old edition (course.yml site.frozen[].hideWithPrevious): noindex in its
 *  head (after a <head> with or without attributes), unless it has a robots line or no head. */
export function hiddenFolderPage(buf) {
  const html = buf.toString('utf8');
  if (!HIDE_OLD || /<meta name="robots"/.test(html) || !/<head(\s[^>]*)?>/.test(html)) return buf;
  return Buffer.from(html.replace(/<head(\s[^>]*)?>/, (h) => `${h}${NOINDEX}`));
}

/** The 2026 front page as it stands at /2026/. */
export function page2026(archiveIndex) {
  const s = archiveIndex.toString('utf8')
    .replace('href="./assets/', 'href="../assets/').replace('src="./assets/', 'src="../assets/');
  return Buffer.from(noindex(afterFirstSub(s, `/${OLD}/`), `/${OLD}/`));
}

/** The 2027 list as it stands at /: /2027/index.html with its assets read from /2027/assets/. */
export function frontPage(list2027) {
  return Buffer.from(list2027.toString('utf8')
    .replace('href="./assets/', `href="./${FRONT}/assets/`).replace('src="./assets/', `src="./${FRONT}/assets/`));
}

/**
 * The bytes the archive file `rel` (path under the site, no leading slash) must have in
 * the built site. `site` is the built site, for the front page (a copy of the 2027 list).
 */
export function expected2026(rel, buf, site) {
  if (!SWITCHED) return buf;
  if (rel === 'index.html') return frontPage(readFileSync(join(site, FRONT, 'index.html')));
  if (HIDE_OLD && rel === 'workbook/sitemap.xml') return Buffer.from(EMPTY_SITEMAP);
  if (HIDE_OLD && rel === 'workbook/sitemap.xml.gz') return gzipSync(Buffer.from(EMPTY_SITEMAP), { level: 9 });
  if (!rel.endsWith('.html')) return buf;
  let s = buf.toString('utf8');
  if (rel === 'all/index.html') s = afterFirstSub(s, '/all/');
  else if (rel.startsWith('workbook/') && s.includes(ARTICLE)) s = once(s, ARTICLE, WORKBOOK_LINE, `/${rel}`);
  const out = noindex(s, `/${rel}`);
  return out === buf.toString('utf8') ? buf : Buffer.from(out);
}

/** Files the switch adds outside the archive: path → bytes. */
export function added2026(archive) {
  if (!SWITCHED) return {};
  return { [`${OLD}/index.html`]: page2026(readFileSync(join(archive, 'index.html'))) };
}
