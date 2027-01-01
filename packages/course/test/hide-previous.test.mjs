// decks.json `showPrevious`: what the site build makes of an old edition's files (edition-switch.mjs), and the glossary page.
import test from 'node:test'; import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
import { spawnSync } from 'node:child_process'; import { fix } from './util.mjs'

const SLIDES = join(import.meta.dirname, '..', 'slides')
const NOINDEX = '<meta name="robots" content="noindex">'
const YML = `
site:
  repo: a/b
  base: /b
  edition: '2027'
  frozen: [{ edition: '2026', release: edition-2026, asset: e.tar.gz }]
  switch:
    landingLine: '<p class="sub">The autumn {old} edition; now {front}</p>'
    workbookLine: '<p>Now: autumn {front}</p>'
`
const course = (t, showPrevious) => {
  const d = mkdtempSync(join(tmpdir(), 'course-hide-')); t.after(() => rmSync(d, { recursive: true, force: true })); cpSync(fix('slides-course'), d, { recursive: true })
  writeFileSync(join(d, 'course.yml'), readFileSync(join(d, 'course.yml'), 'utf8') + YML)
  const f = join(d, 'content', 'decks.json'), m = JSON.parse(readFileSync(f, 'utf8'))
  Object.assign(m, { front: 2027, site: { url: 'https://a.github.io/b' } }); if (showPrevious !== undefined) m.showPrevious = showPrevious
  writeFileSync(f, JSON.stringify(m)); return d
}
const run = (d, code) => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: d, encoding: 'utf8', env: { ...process.env, COURSE_CONFIG: '', COURSE_ROOT: d } })
  assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout.trim().split('\n').at(-1))
}
const pages = (d) => run(d, `
  const { expected2026, hiddenFolderPage } = await import(${JSON.stringify(join(SLIDES, 'edition-switch.mjs'))})
  const at = (rel, s) => expected2026(rel, Buffer.from(s), '.').toString('latin1')
  console.log(JSON.stringify({
    deck: at('03-x/index.html', '<html><head><title>x</title></head></html>'),
    own: at('04-x/index.html', '<html><head><meta name="robots" content="none"></head></html>'),
    book: at('workbook/a/index.html', '<head></head><article class="md-content__inner md-typeset">text'),
    map: at('workbook/sitemap.xml', '<urlset><url/></urlset>'), file: at('03-x/a.js', '<head>'),
    folder: hiddenFolderPage(Buffer.from('<head lang="en"></head>')).toString() }))`)

for (const [name, value] of [['unset', undefined], ['false', false]]) test(`showPrevious ${name}: every old page keeps its text and is out of the search indexes`, (t) => {
  const p = pages(course(t, value))
  assert.equal(p.deck, `<html><head>\n${NOINDEX}<title>x</title></head></html>`)
  assert.equal(p.own, '<html><head><meta name="robots" content="none"></head></html>', 'its own robots line stays')
  assert.equal(p.book, `<head>\n${NOINDEX}</head><article class="md-content__inner md-typeset"><p>Now: autumn 2027</p>text`)
  assert.doesNotMatch(p.map, /<url\/>/); assert.equal(p.file, '<head>', 'only pages change')
  assert.equal(p.folder, `<head lang="en">\n${NOINDEX}</head>`)
})
test('showPrevious true: the old files as they are, with the line that names the present course', (t) => {
  const p = pages(course(t, true))
  assert.equal(p.deck, '<html><head><title>x</title></head></html>')
  assert.equal(p.book, '<head></head><article class="md-content__inner md-typeset"><p>Now: autumn 2027</p>text')
  assert.equal(p.map, '<urlset><url/></urlset>'); assert.equal(p.folder, '<head lang="en"></head>')
})

test('the workbook\'s A–Z page names an old lecture only with showPrevious true', (t) => {
  for (const [value, old] of [[undefined, false], [false, false], [true, true]]) {
    const d = course(t, value), f = join(d, 'content', 'decks.json'), m = JSON.parse(readFileSync(f, 'utf8'))
    m.decks = [{ ...m.decks[0], head: undefined }, { ...m.decks[2], slug: '03-old' }]; writeFileSync(f, JSON.stringify(m))
    mkdirSync(join(d, 'content', 'glossary', '2027'), { recursive: true })
    const row = (term) => `| Term | Meaning | First on |\n|---|---|---|\n| ${term} | a meaning | X |\n`
    writeFileSync(join(d, 'content', 'glossary', '2027', '01.md'), row('newword')); writeFileSync(join(d, 'content', 'glossary', '03.md'), row('oldword'))
    const made = run(d, `const { genGlossary } = await import(${JSON.stringify(join(SLIDES, 'gen-glossary.mjs'))}); const m = JSON.parse((await import('node:fs')).readFileSync('content/decks.json')); console.log(JSON.stringify([...(await genGlossary(m)).keys()]))`)
    assert.deepEqual(made, ['01-first', '03-old'])
    const page = readFileSync(join(d, 'workbook', 'docs', 'glossary.md'), 'utf8')
    assert.match(page, /newword/); assert[old ? 'match' : 'doesNotMatch'](page, /oldword/, `showPrevious ${value}`)
  }
})
