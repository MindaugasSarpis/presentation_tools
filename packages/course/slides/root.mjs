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
/** A script of this package, to run with node from the course's root. */
export const script = (name) => join(PKG, name)

/** The editions the builds and gates take (course.yml `slides.editions`, e.g. ['2027']); unset: every deck. A deck's
 *  edition is its `edition` in decks.json. Decks of other editions stay in the manifest (dev, review, the glossary and
 *  the entries still see them) but are not built, gated or timed: an edition served from a frozen archive. */
export const EDITIONS = S.editions ? new Set(S.editions.map(String)) : null
export const isBuilt = (deck) => !EDITIONS || EDITIONS.has(String(deck.edition ?? ''))
/** decks.json with only the decks of the built editions. */
export function builtManifest(text) {
  const m = JSON.parse(text)
  return EDITIONS ? { ...m, decks: m.decks.filter(isBuilt) } : m
}
