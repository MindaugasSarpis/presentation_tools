#!/usr/bin/env node
// The workbook (MkDocs Material) and the two files it takes from the packages: the step view and diagrams
// (presentation-course mkdocs/steps.js → docs/javascripts/steps.js) and the look (presentation-style,
// mkdocs/course.css in the course's look → docs/stylesheets/course.css). The course's mkdocs.yml names them as extra_javascript and
// extra_css; the copies are generated (the course ignores them in git) and written before every MkDocs run.
//
//   course slides workbook-check        mkdocs build --strict into a temporary folder ($MKDOCS for another mkdocs)
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { PKG, WORKBOOK, WORKBOOK_DOCS } from './root.mjs'
import { courseLook, style } from './look.mjs'

/** Copy the packages' workbook files into docs/; returns what was written. */
export function prepareWorkbook() {
  const wrote = []
  const put = (from, to) => { mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); wrote.push(to) }
  put(join(PKG, '..', 'mkdocs', 'steps.js'), join(WORKBOOK_DOCS, 'javascripts', 'steps.js'))
  const look = courseLook()
  if (look) { const to = join(WORKBOOK_DOCS, 'stylesheets', 'course.css'); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, style.workbookCss(look)); wrote.push(to) }
  return wrote
}

/** The pictures of a built workbook in the look's colours (they are committed with the base's). */
export const colourWorkbook = (dir) => { const look = courseLook(); return look ? style.recolourTree(dir, look) : 0 }

if (process.argv[1] && process.argv[1].endsWith('workbook.mjs')) {
  if (!existsSync(join(WORKBOOK, 'mkdocs.yml'))) { console.log(`– no workbook (${join(WORKBOOK, 'mkdocs.yml')})`); process.exit(0) }
  prepareWorkbook()
  const out = mkdtempSync(join(tmpdir(), 'workbook-'))
  const r = spawnSync(process.env.MKDOCS || 'mkdocs', ['build', '--strict', '-f', join(WORKBOOK, 'mkdocs.yml'), '-d', out], { stdio: 'inherit' })
  rmSync(out, { recursive: true, force: true })
  if (r.error) { console.error(`mkdocs: ${r.error.message} (install mkdocs and mkdocs-material, or set $MKDOCS)`); process.exit(2) }
  process.exit(r.status ?? 1)
}
