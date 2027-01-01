#!/usr/bin/env node
/**
 * changed-decks.mjs — which decks does a change set touch? Powers `course slides qa --changed-since <ref>` (qa-all.mjs).
 * The decks are those of the slides that changed-slides.mjs finds: a slide file, and a component, figure or data file
 * followed to the slides that use it; only the theme, a look, the addons and the course's settings widen to every deck.
 *
 *   course slides changed <ref>     print the slides and why (no build)
 *
 * The WORKING TREE is compared with the merge-base of <ref> and HEAD (committed, uncommitted and untracked), so the answer is
 * the same locally before a push and in CI after checkout. A ref git cannot resolve: every deck.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atText, gitChanges, selectSlides } from './changed-slides.mjs';
import { builtManifest, CONTENT, MANIFEST, ROOT, script, SUB_PARTS, WORKBOOK } from './root.mjs';

const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WB = esc(relative(ROOT, WORKBOOK).split(sep).join('/'));
/** Paths that reach no slide. */
export const IGNORE = [
  new RegExp(`^${WB}/`), /^videos\//, /^misc\//, /^figures\//, /^\.(?!github\/|npmrc)/, /^LICENSE/, /^[^/]+\.(md|ya?ml\.example)$/, /^env\.ya?ml$/, /^skills-lock\.json$/,
  // the source folder of a frozen part of the site (/ff2026/): served from its archive
  ...SUB_PARTS.map((p) => new RegExp(`^${esc(p.at)}/`)),
  // the course's docs/, unless the slides live under it
  ...(/^docs(\/|$)/.test(relative(ROOT, CONTENT).split(sep).join('/')) ? [] : [/^docs\//]),
];

/** The glossary slides are generated, and git does not hold them: written first, so that their number is the one the build has. */
export function writeEntries() {
  const r = spawnSync(process.execPath, [script('gen-entries.mjs')], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, EDITION: '' } });
  if (r.status !== 0) { console.error(r.stdout + r.stderr); process.exit(2); }
}

/** The slides changed since `ref`, with all that selectSlides says; `null` when git cannot resolve it. */
export function slidesSince(ref, root = ROOT) {
  const git = gitChanges(ref, root);
  if (!git) return null;
  const { decks } = builtManifest(readFileSync(MANIFEST, 'utf8'));
  writeEntries();
  return selectSlides({ changes: git.changes, old: git.old, decks, root, content: CONTENT, ignore: IGNORE });
}

/** One-call helper for qa-all.mjs: { all, slugs, reason, source }. What the change map cannot place is every deck: this gate guards the
 *  deploy. `source`: the gates that read only the sources (style, fidelity) go over every deck. */
export function decideFor(ref, root) {
  const { decks } = builtManifest(readFileSync(MANIFEST, 'utf8'));
  const pick = slidesSince(ref, root);
  if (!pick) return { all: true, slugs: decks.map((d) => d.slug), source: true, reason: `cannot resolve ${ref} in this checkout` };
  const wide = pick.unused.length ? `${pick.unused[0]}${pick.unused.length > 1 ? ` and ${pick.unused.length - 1} more` : ''}: no slide names it` : pick.tools ? 'a new version of presentation-course' : null;
  if (wide) return { all: true, slugs: decks.map((d) => d.slug), source: true, reason: wide };
  const slugs = decks.map((d) => d.slug).filter((s) => pick.slides.has(s)); // manifest order
  const why = [...pick.why.slice(0, 6), ...(pick.why.length > 6 ? [`+${pick.why.length - 6} more`] : [])].join('; ');
  return { all: slugs.length === decks.length, slugs, source: pick.source, reason: why || 'no change to a slide' };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ref = process.argv[2];
  if (!ref) { console.error('usage: course slides changed <ref>'); process.exit(2); }
  const pick = slidesSince(ref);
  if (!pick) { console.error(`cannot resolve ${ref} in this checkout: every deck`); process.exit(2); }
  for (const w of pick.why) console.log(`  ${w}`);
  for (const p of pick.unused) console.log(`  ${p}: named by no slide`);
  console.log(pick.slides.size ? `${[...pick.slides.values()].reduce((n, l) => n + l.length, 0)} slide(s) in ${pick.slides.size} deck(s): ${atText(pick.slides)}` : 'no slide changed');
}
