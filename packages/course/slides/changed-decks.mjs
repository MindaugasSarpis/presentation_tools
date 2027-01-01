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
import { readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atText, gitChanges, selectSlides } from './changed-slides.mjs';
import { builtManifest, CONTENT, MANIFEST, ROOT, WORKBOOK } from './root.mjs';

const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WB = esc(relative(ROOT, WORKBOOK).split(sep).join('/'));
/** Paths that reach no slide. */
export const IGNORE = [
  new RegExp(`^${WB}/`), /^videos\//, /^misc\//, /^figures\//, /^\.(agents|claude|vscode|gitignore)/, /^LICENSE/, /^[^/]+\.(md|ya?ml\.example)$/, /^env\.ya?ml$/, /^skills-lock\.json$/,
  // the course's docs/, unless the slides live under it
  ...(/^docs(\/|$)/.test(relative(ROOT, CONTENT).split(sep).join('/')) ? [] : [/^docs\//]),
];

/** The slides changed since `ref`, with all that selectSlides says; `null` when git cannot resolve it. */
export function slidesSince(ref, root = ROOT) {
  const git = gitChanges(ref, root);
  if (!git) return null;
  const { decks } = builtManifest(readFileSync(MANIFEST, 'utf8'));
  return selectSlides({ changes: git.changes, old: git.old, decks, root, content: CONTENT, ignore: IGNORE });
}

/** One-call helper for qa-all.mjs: { all, slugs, reason }. */
export function decideFor(ref, root) {
  const { decks } = builtManifest(readFileSync(MANIFEST, 'utf8'));
  const pick = slidesSince(ref, root);
  if (!pick) return { all: true, slugs: decks.map((d) => d.slug), reason: `cannot resolve ${ref} in this checkout` };
  const slugs = decks.map((d) => d.slug).filter((s) => pick.slides.has(s)); // manifest order
  const why = [...pick.why.slice(0, 6), ...(pick.why.length > 6 ? [`+${pick.why.length - 6} more`] : [])].join('; ');
  return { all: slugs.length === decks.length, slugs, reason: why || 'no change to a slide' };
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
