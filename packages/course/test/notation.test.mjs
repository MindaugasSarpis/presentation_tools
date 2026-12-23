import test from 'node:test'; import assert from 'node:assert/strict'
import { loadNotation, loadTerms, checkNotation, checkTerms, checkPages, macros } from '../lib/notation.mjs'; import { loadMap } from '../lib/map.mjs'; import { readSite } from '../lib/site.mjs'; import { fix, cli, variant } from './util.mjs'
const N = (...s) => loadNotation(s.length ? variant('notation.yml', ...s) : fix('notation.yml')), map = loadMap(fix('map.yaml'))

test('a clean registry', () => { assert.deepEqual(checkNotation(N(), map), []); assert.deepEqual(checkTerms(loadTerms(fix('terms.yml')), map), []) })
test('two symbols with one macro, a missing meaning, an unknown topic, a macro that is no command', () => {
  assert.match(checkNotation(N(["'\\radius'", "'\\hyp'"]), map).join('\n'), /\\hyp stands for hypotenuse and radius/)
  assert.match(checkNotation(N(['meaning: "the radius of a circle or a sphere", ', '']), map).join('\n'), /radius: no meaning/)
  assert.match(checkNotation(N(['topic: G1', 'topic: Z1']), map).join('\n'), /hypotenuse: topic Z1 is not in the map/)
  assert.match(checkNotation(N(["'\\hyp'", "'hyp'"]), map).join('\n'), /hypotenuse: "hyp" is not a macro name/)
})
test('a macro may not take the name of a TeX command', () => assert.match(checkNotation(N(["'\\hyp'", "'\\frac'"]), map).join('\n'), /hypotenuse: \\frac is a TeX command already/))
test('a macro whose TeX does not compile', () => assert.match(checkNotation(N(["tex: 'R'", "tex: 'R_{'"]), map).join('\n'), /radius: \\radius does not compile/))
test('two symbols printed alike are reported', () => assert.match(checkNotation(N(["tex: 'R'", "tex: 'c'"]), map).join('\n'), /hypotenuse and radius are both printed as c/))
test('a term defined twice, also by another name', () => assert.match(checkTerms(loadTerms(variant('terms.yml', ['term: great circle', 'term: longest side'])), map).join('\n'), /"longest side" is defined twice: hypotenuse and longest side/))
test('one registry gives the macros of MyST, KaTeX and LaTeX', () => {
  assert.deepEqual(macros(N(), 'katex'), { '\\hyp': 'c', '\\radius': 'R', '\\dist': 'd(#1,#2)' })
  assert.match(macros(N(), 'latex'), /\\newcommand\{\\dist\}\[2\]\{d\(#1,#2\)\}/); assert.match(macros(N(), 'myst'), /'\\hyp': 'c'/)
})
test('pages: a symbol typed bare, a macro no registry knows', () => {
  const site = readSite(fix('site')); assert.deepEqual(checkPages(site, N()), [])
  const eq = site.find((p) => p.topic === 'G2'); const walk = (n) => { if (n.label === 'eq-G2-circle') n.value = 'x^2 + y^2 = r_{0}^2 + \\foo'; (n.children ?? []).forEach(walk) }; walk(eq.mdast)
  const e = checkPages(site, N()).join('\n'); assert.match(e, /circles\.md:\d+: "r_0" typed bare; write \\radius/); assert.match(e, /circles\.md:\d+: \\foo is not in the registry/)
})
test('command line', () => { assert.equal(cli('notation', 'check', fix('notation.yml'), '--map', fix('map.yaml'), '--site', fix('site')).code, 0); assert.match(cli('notation', 'macros', fix('notation.yml'), '--for', 'katex').out, /"\\\\hyp"/) })
