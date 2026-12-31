// The addon's Vite config: Slidev loads it from the addon's folder; its plugins and chunk rules.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import config from '../vite.config.mjs'
import { figureHash, manualChunks, withHashes, katexCss, resolvePlugin } from '../lib/vite/index.mjs'

test('vite.config.mjs: the fixes, the figure hash, the resolve plugin and the chunk rule', () => {
  assert.deepEqual(config.plugins.map((p) => p.name), ['slidev-addon-course:fixes', 'slidev-addon-course:figure-hash', 'slidev-addon-course:resolve'])
  assert.equal(config.build.rollupOptions.output.manualChunks, manualChunks)
})

test('chunks: Shiki and the Monaco types left to the bundler; icons, Vue and file-saver in their own', () => {
  assert.equal(manualChunks('/x/node_modules/shiki/dist/index.mjs'), undefined)
  assert.equal(manualChunks('/@slidev-monaco-types/a'), undefined)
  assert.equal(manualChunks('~icons/carbon/x'), 'modules/unplugin-icons')
  assert.equal(manualChunks('/x/node_modules/vue/dist/vue.js'), 'modules/vue')
  assert.equal(manualChunks('/x/node_modules/@vue/shared/index.js'), 'modules/vue')
  assert.equal(manualChunks('/x/node_modules/file-saver/a.js'), 'modules/file-saver')
})

test('figure hash: the URLs of files in public/figures, closed by a quote, a paren, a space or #', () => {
  const h = (n) => ({ 'viz_a.svg': '1a2b3c4d', 'sub/p.png': 'ffffffff' }[n] ?? null)
  assert.equal(withHashes('"/figures/viz_a.svg" url(/x/figures/viz_a.svg) `/figures/sub/p.png#z`', h),
    '"/figures/viz_a.svg?v=1a2b3c4d" url(/x/figures/viz_a.svg?v=1a2b3c4d) `/figures/sub/p.png?v=ffffffff#z`')
  assert.equal(withHashes('"/figures/viz_a.svg?v=1" "/figures/none.svg"', h), '"/figures/viz_a.svg?v=1" "/figures/none.svg"')
  // the plugin reads the deck's publicDir
  const dir = mkdtempSync(join(tmpdir(), 'course-pub-'))
  mkdirSync(join(dir, 'figures'))
  writeFileSync(join(dir, 'figures', 'viz_b.svg'), '<svg/>')
  const p = figureHash()
  p.configResolved({ publicDir: dir })
  p.buildStart()
  assert.equal(p.renderChunk('"/figures/viz_b.svg"').code, '"/figures/viz_b.svg?v=d4dc5666"')
  assert.equal(p.renderChunk('nothing'), null)
})

test('resolve: katex-css from the deck\'s Slidev; explain3d and presentation-style deduped when the deck has them', () => {
  assert.match(katexCss(new URL('..', import.meta.url).pathname), /katex\/dist\/katex\.min\.css$/)
  const here = resolvePlugin().config({ root: new URL('../example', import.meta.url).pathname })
  assert.match(here.resolve.alias['katex-css'], /katex\.min\.css$/)
  assert.deepEqual(here.resolve.dedupe, ['slidev-addon-explain3d', 'presentation-style'])
  const bare = resolvePlugin().config({ root: mkdtempSync(join(tmpdir(), 'course-bare-')) })
  assert.deepEqual(bare.resolve.dedupe, [])
})
