// `course slides <verb> …`, `course timing …`, `course site …`: each runs one script of this folder with node, from the
// course's root (root.mjs), its options passed on as they are. The scripts keep their own option parsing and help.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { PKG, ROOT } from './root.mjs'

// verb → [script, what it does]
export const VERBS = {
  'slides entries': ['gen-entries.mjs', 'the entry deck.<slug>.md of each deck, public/lectures.json, the glossary slides'],
  'slides dev': ['dev.mjs', 'dev-serve one deck: a number, slug or part of a title'],
  'slides build': ['build-all.mjs', 'every deck, the list page and the workbook into dist/ (--flat-base, --edition, --only, --all <dir>)'],
  'slides preview': ['preview.mjs', 'one edition on this machine, as it would be deployed (--build)'],
  'slides qa': ['qa-all.mjs', 'the gates: every deck at base / , overflow, fidelity, style, fonts, landing (--only, --changed-since, --shots)'],
  'slides review': ['review.mjs', 'one deck: build, overflow gate, screenshots, contact sheets, timing (--since, --from, --to)'],
  'slides changed': ['changed-decks.mjs', 'which slides and decks a change since <ref> touches'],
  'look preview': ['look-preview.mjs', 'a few slides in one or more looks, side by side (--look a,b --slides cover,demo,07:22,landing)'],
  'look check': ['check-look.mjs', 'no colour typed by hand, and no picture with a colour a look would not change'],
  'check --changed': ['check-fast.mjs', 'the gates on the slides changed since [<ref>] (default: not committed yet)'],
  'check --slides': ['check-fast.mjs', 'the gates on these slides: 07:20-25,03:4'],
  'slides style': ['check-style.mjs', 'the slide-convention gate (--only, --quiet)'],
  'slides words': ['slide-words.mjs', 'words of prose per slide of a deck (--max 25)'],
  'slides runners': ['check-runners.mjs', 'press ▶ on every Python runner block (needs the Pyodide CDN)'],
  'slides demos': ['check-demos.mjs', 'press every control of every demo, in the built decks'],
  'slides overflow': ['check-slides.mjs', 'the overflow gate on one built deck'],
  'slides fidelity': ['check-fidelity.mjs', 'figures vector and crisp'],
  'slides fonts': ['check-fonts.mjs', 'every glyph on a slide in the faces the deck loads'],
  'slides overview': ['check-overview.mjs', 'the cost of the quick overview of a built deck'],
  'slides serve': ['serve-local.mjs', 'serve a folder with byte ranges (videos)'],
  'slides workbook-check': ['workbook.mjs', 'the workbook builds with mkdocs --strict (the packages\' files copied in first)'],
  'slides release': ['release.mjs', 'decks 01–N live, the rest draft (`all`: all live; no argument: show)'],
  timing: ['timing-report.mjs', 'minutes per deck and seminar against the slot (--check: exit 1 under the band)'],
  glossary: ['gen-glossary.mjs', 'the glossary slides of each deck and the workbook\'s A–Z page'],
  curriculum: ['curriculum-map.mjs', 'the curriculum map of the 2027 decks (--check)'],
  'figures measure': ['measure-figures.mjs', 'the size each figure is shown at, into figures/src/sizes.json'],
  'landing build': ['build-landing.mjs', 'the list page with the landing\'s scene'],
  'landing check': ['check-landing.mjs', 'the list page in a browser'],
  'landing banner': ['render-banner.mjs', 'stills of the landing\'s scene'],
  'landing gif': ['render-gif.mjs', 'a GIF/WebP of the landing\'s scene'],
  'site build': ['build-site.mjs', 'the deploy build: the frozen editions, the edition built here, the checks'],
  'site check': ['check-site.mjs', 'a built site or the live address: every frozen address, its bytes, the new edition'],
  'site serve': ['serve-site.mjs', 'serve a built site under its prefix, as GitHub Pages does'],
  'site archive': ['archive.mjs', 'a frozen part (--part name): pack, fetch, verify'],
}

export const HELP = `\nA course of Slidev decks (course.yml \`slides:\`; README, "A course of decks"); options go to the script:\n` +
  Object.entries(VERBS).map(([v, [, what]]) => `course ${v.padEnd(18)} ${what}`).join('\n') + '\n'

/** The verb that argv starts with, or null. `course check <topic>` is another command (bin/course.mjs). */
export function verbOf(argv) {
  if (argv[0] === 'check') return argv.includes('--slides') ? 'check --slides' : argv.includes('--changed') ? 'check --changed' : null
  const two = argv.slice(0, 2).join(' ')
  return Object.hasOwn(VERBS, two) ? two : Object.hasOwn(VERBS, argv[0]) ? argv[0] : null
}

/** Run it; resolves to the script's exit code. */
export function run(verb, argv) {
  const rest = argv.slice(verb.startsWith('check ') ? 1 : verb.split(' ').length)
  const file = join(PKG, VERBS[verb][0])
  const py = file.endsWith('.py')
  if (!existsSync(file)) { console.error(`${file}: missing`); return 2 }
  const env = { ...process.env, COURSE_ROOT: ROOT, INIT_CWD: process.env.INIT_CWD || process.cwd() }
  // --look <name>, on any command: another look than course.yml's for this run
  const l = rest.indexOf('--look')
  if (l > -1 && verb !== 'look preview') {
    if (!rest[l + 1] || rest[l + 1].startsWith('--')) { console.error('--look has no value'); return 2 }
    env.PRESENTATION_LOOK = rest[l + 1]; rest.splice(l, 2)
  }
  const r = spawnSync(py ? 'python3' : process.execPath, [file, ...rest], { cwd: ROOT, stdio: 'inherit', env })
  if (r.error) { console.error(r.error.message); return 2 }
  return r.status ?? 1
}
