// Every figure URL a built deck holds carries the figure's content hash, `/figures/viz_x.svg?v=1a2b3c4d`. A file in
// public/ keeps its name when its content changes, and GitHub Pages lets a browser keep a file for 10 minutes
// (max-age=600): after a deploy of the data analysis course (10 Nov 2026) a browser in the lecture room showed an old
// figure in a new layout. With the hash in the URL a changed figure is a new URL, and the chunk that names it changes
// its own hashed name with it. Slide sources keep `/figures/viz_x.svg`; `slidev dev` is left as it is.
//
// The figures are read from the deck's public folder (Vite's publicDir: <deck folder>/public), folder `figures/`.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// A figure URL as it stands in a built chunk: `<base>figures/<name>.<ext>` closed by a quote, a backtick, a
// parenthesis, a space or a `#`. One that already has a query is left alone.
export const FIGURE_URL = /\/figures\/([\w\-./]+?\.(?:svg|png|jpe?g|jfif|gif|webp|avif))(?=[`'"\s)#])/g

/** code with `?v=<8 hex of sha256>` after each figure URL whose file is in `dir`. */
export function withHashes(code, hashOf) {
  return code.replace(FIGURE_URL, (url, name) => {
    const h = hashOf(name)
    return h ? `${url}?v=${h}` : url
  })
}

export function figureHash({ dir = null } = {}) {
  let figures = dir
  let look = null // presentation-style's plugin, when the deck has it: an SVG is served in the look's colours
  const served = (file) => (look && !look.identity && file.endsWith('.svg') ? look.text(readFileSync(file, 'utf8')) : readFileSync(file))
  const hashes = new Map()
  const hashOf = (name) => {
    if (!hashes.has(name)) {
      const file = join(figures, name)
      hashes.set(name, figures && !name.includes('..') && existsSync(file)
        ? createHash('sha256').update(served(file)).digest('hex').slice(0, 8)
        : null)
    }
    return hashes.get(name)
  }
  const hash = (code) => withHashes(code, hashOf)
  return {
    name: 'slidev-addon-course:figure-hash',
    apply: 'build',
    // after Vite's own asset plugin, which writes the base into public URLs
    enforce: 'post',
    configResolved(config) {
      look = config.plugins?.find((p) => p.name === 'presentation-style:look')?.api ?? null
      if (!dir && config.publicDir) figures = join(config.publicDir, 'figures')
    },
    buildStart() { hashes.clear() },
    // the slides' code
    renderChunk(code) {
      const out = hash(code)
      return out === code ? null : { code: out, map: null }
    },
    // index.html: Slidev's <link rel="preload" as="image"> of every figure
    transformIndexHtml: { order: 'post', handler: hash },
  }
}
