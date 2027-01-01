// Where a course of Slidev decks keeps its parts. Every `course slides …` script reads its paths from here, so the
// scripts are the same for any course; the course says where things are in the `slides:` block of its course.yml
// (README, "A course of decks"). Without a course.yml the project is the current folder and the defaults below hold:
// they are the layout of the data analysis course, where these scripts come from.
//
//   slides:
//     content: lectures/content          # decks.json, slides/, components/, public/, glossary/, the generated entries
//     workbook: lectures/workbook        # mkdocs.yml and docs/ (seminars in docs/seminars)
//     landing: landing                   # the landing's own scene: vite.config.mjs, og.png (optional)
//     config: config                     # the gates' data: fidelity-allow.json, the frozen editions' lists
//     curriculum: docs/curriculum-2027   # the curriculum map's output (course curriculum)
//     figureSizes: figures/src/sizes.json  # what course figures measure writes
import { existsSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readYaml } from '../lib/read.mjs'

/** This folder: the scripts call each other by path. */
export const PKG = dirname(fileURLToPath(import.meta.url))

function findConfig(from) {
  if (process.env.COURSE_CONFIG) return resolve(process.env.COURSE_CONFIG)
  for (let d = resolve(from); ; d = dirname(d)) {
    if (existsSync(join(d, 'course.yml'))) return join(d, 'course.yml')
    if (dirname(d) === d) return null
  }
}

const file = findConfig(process.env.COURSE_ROOT || process.cwd())
const data = file ? readYaml(file) ?? {} : {}
/** The course's root: the folder of its course.yml (or its `root:`), else $COURSE_ROOT, else the current folder. */
export const ROOT = file ? (data.root ? resolve(dirname(file), data.root) : dirname(file)) : resolve(process.env.COURSE_ROOT || process.cwd())
/** The whole course.yml (empty without one). */
export const CONFIG = data
const S = data.slides ?? {}
const at = (p, d) => { const v = p ?? d; return v == null ? null : isAbsolute(v) ? v : join(ROOT, v) }

export const CONTENT = at(S.content, 'lectures/content')
export const MANIFEST = join(CONTENT, 'decks.json')
export const WORKBOOK = at(S.workbook, 'lectures/workbook')
export const WORKBOOK_DOCS = join(WORKBOOK, 'docs')
export const SEMINARS = join(WORKBOOK_DOCS, 'seminars')
export const LANDING = at(S.landing, 'landing')
export const CONF = at(S.config, 'config')
export const CURRICULUM = at(S.curriculum, 'docs/curriculum-2027')
export const FIGURE_SIZES = at(S.figureSizes, 'figures/src/sizes.json')
/** The look written into each 2027 entry (`look:`, course.yml `slides.look`): the theme puts its class on the page.
 *  Unset: no `look:` key. */
export const LOOK = S.look ?? null
/** The Slidev addons every entry lists (course.yml `slides.addons`); a deck adds its own with `addons` in decks.json. */
export const ADDONS = S.addons ?? ['slidev-addon-python-runner', 'slidev-addon-explain3d']
/** The theme every entry names (course.yml `slides.theme`): a path from the content folder or a package name. */
export const THEME = S.theme ?? './theme'
/** `titleTemplate` and `favicon` of every entry (course.yml `slides.titleTemplate`, `slides.favicon`). */
export const TITLE_TEMPLATE = S.titleTemplate ?? null
export const FAVICON = S.favicon ?? null
// slides.headmatter: deck-level keys written into every entry (after the course's own, before a deck's head file)
export const HEADMATTER = S.headmatter ?? {}
/** A script of this package, to run with node from the course's root. */
export const script = (name) => join(PKG, name)

/** The editions the builds and gates take (course.yml `slides.editions`, e.g. ['2027']); unset: every deck. A deck's
 *  edition is its `edition` in decks.json. Decks of other editions stay in the manifest (dev, review, the glossary and
 *  the entries still see them) but are not built, gated or timed: an edition served from a frozen archive. */
export const EDITIONS = S.editions ? new Set(S.editions.map(String)) : null
export const isBuilt = (deck) => !EDITIONS || EDITIONS.has(String(deck.edition ?? ''))
/** The edition when the course builds just one: what `slides build` and `landing build` take without --edition. */
export const ONE_EDITION = EDITIONS?.size === 1 ? [...EDITIONS][0] : ''
/** The deck `name` means: a slug, a number, a piece of a slug, a piece of a title. Of several the one that is built, then the
 *  newest edition: "7" is this year's Lecture 7, not the frozen one. */
export function findDeck(name, decks) {
  const s = String(name).toLowerCase(), by = [...decks].sort((a, b) => Number(isBuilt(b)) - Number(isBuilt(a)) || Number(b.edition ?? 0) - Number(a.edition ?? 0))
  if (/^\d{1,2}$/.test(s)) return by.find((d) => d.slug === s) ?? by.find((d) => d.slug.startsWith(`${s.padStart(2, '0')}-`)) ?? null
  return by.find((d) => d.slug === s) ?? by.find((d) => d.slug.includes(s)) ?? by.find((d) => String(d.title ?? '').toLowerCase().includes(s)) ?? null
}
/** Stops a run whose --only names a deck that is not among `decks`: nothing would be checked, and that would pass. */
export function needDecks(names, decks) {
  const none = (names ?? []).filter((n) => !decks.some((d) => d.slug === n))
  if (none.length) { console.error(`no deck ${none.map((n) => `"${n}"`).join(', ')} among those built: ${decks.map((d) => d.slug).join(', ')}`); process.exit(2) }
}
/** decks.json with only the decks of the built editions. */
export function builtManifest(text) {
  const m = JSON.parse(text)
  return EDITIONS ? { ...m, decks: m.decks.filter(isBuilt) } : m
}

// The deployed site (course.yml `site:`): the edition built from the tree under /<edition>/, and the frozen parts,
// each a release asset of the course's repository, checked by its SHA-256 and copied in as it is:
//
//   site:
//     repo: owner/name                    # where the releases are
//     base: /name                         # the folder GitHub Pages serves the site under
//     edition: '2027'                     # built here, under /2027/
//     maxGB: 0.9                          # the site unpacked may not be larger
//     frozen:
//       - edition: '2026'                 # the earlier edition, at the site's root (at: '')
//         release: edition-2026
//         asset: edition-2026.tar.gz
//         sha256: config/archive-2026.sha256
//         addresses: config/addresses-2026.json   # every address of it, with title and anchors
//       - name: ff2026                    # a frozen folder of its own
//         at: ff2026
//         release: ff2026
//         asset: ff2026.tar.gz
//         sha256: config/ff2026.sha256
//         hideWithPrevious: true          # noindex on its pages while decks.json `showPrevious` is off
//     switch:                             # decks.json `front` names a newer edition than the root part's
//       landingLine: '<p class="sub">… {base} … {front} …</p>'   # put under the first line of the old front pages
//       workbookLine: '<div class="admonition info">…</div>'     # put on top of each old workbook page
const T = data.site ?? {}
const part = (p) => ({ ...p, name: p.name ?? p.release ?? p.edition, at: p.at ?? '', sha256: at(p.sha256), addresses: p.addresses ? at(p.addresses) : null })
export const SITE = {
  repo: T.repo ?? null,
  base: T.base ?? null,
  edition: String(T.edition ?? '2027'),
  maxGB: T.maxGB ?? 0.9,
  frozen: (T.frozen ?? []).map(part),
  switch: T.switch ?? {},
}
/** The frozen part at the site's root: the earlier edition. */
export const ROOT_PART = SITE.frozen.find((p) => !p.at) ?? null
/** The frozen parts in folders of their own (ff2026). */
export const SUB_PARTS = SITE.frozen.filter((p) => p.at)
