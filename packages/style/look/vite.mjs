// The look in a deck. The theme loads this plugin in every deck (slidev/setup/vite-plugins.ts), and so does
// slidev-addon-course, for a deck with another theme; the second copy stands back.
//
// The look is the deck's `look:` (headmatter), or $PRESENTATION_LOOK for one run: that replaces the look of a deck that has
// one and leaves a deck without a look alone. It is found in <deck folder>/looks/<name>.json, then in this package.
// These files of the package are answered with the look's values, whoever imports them and by whatever path:
//   slidev/styles/tokens.css   the custom properties, and the look's over them
//   slidev/styles/look-rules.css   the rules of the look's own (looks/<name>.css), after all others of the theme
//   look/colours.js            the colours for setup files and components, and the class of the look's rules
//   palette/palette.js         the colours of 3D scenes and drawn figures
// The explainers' own fixed colours (slidev-addon-explain3d engine/palette.js) take the look's too, and the colours written
// into the deck's pictures and data are replaced (recolour.mjs): in the output of a build, and as `slidev dev` serves them.
import fs from 'node:fs'
import path from 'node:path'
import { tokensCss } from '../gen/css.mjs'
import { paletteJs } from '../gen/palette.mjs'
import { loadLook, lookCss, recolourer, recolourTree } from './index.mjs'

export const NAME = 'presentation-style:look'
const OWN = (file) => new RegExp(`[\\\\/](?:presentation-style|style)[\\\\/]${file.replace(/[/.]/g, (c) => (c === '/' ? '[\\\\/]' : '\\.'))}$`)
const TOKENS = OWN('slidev/styles/tokens.css'), COLOURS = OWN('look/colours.js'), PALETTE = OWN('palette/palette.js'), RULES = OWN('slidev/styles/look-rules.css')
const EXPLAIN = /[\\/](?:slidev-addon-)?explain3d[\\/]engine[\\/]palette\.js$/

/** The name of the look of a deck: its headmatter's, replaced by $PRESENTATION_LOOK. */
export const lookName = (headmatter, env = process.env) => {
  const own = String(headmatter?.look ?? '').trim()
  return own && (env.PRESENTATION_LOOK?.trim() || own)
}

export const coloursModule = (l) => [
  `export const look = ${JSON.stringify(l.name)}`, `export const css = ${JSON.stringify(l.css)}`, `export const classes = ${JSON.stringify(l.classes)}`,
  `export const colours = ${JSON.stringify(l.colours)}`, `export const code = ${JSON.stringify({ ...l.code, accent: l.colours.accent, dim: l.colours.dim })}`, '',
].join('\n')

export function lookPlugin({ root, headmatter = {} }) {
  const dirs = [path.join(root, 'looks')]
  let look = loadLook(lookName(headmatter), { dirs }), colour = recolourer(look), off = false, outDir = null, publicDir = null
  const clean = (id) => id.split('?')[0]
  const self = {
    name: NAME,
    enforce: 'pre',
    // figure-hash.mjs (slidev-addon-course) reads this: a figure's address follows the colours it is served in
    api: { text: (s) => colour.text(s), get identity() { return colour.identity }, get look() { return look } },
    config: () => ({ optimizeDeps: { exclude: ['presentation-style'] } }),
    configResolved(config) {
      off = config.plugins.find((p) => p.name === NAME) !== self
      outDir = path.resolve(config.root, config.build.outDir); publicDir = config.publicDir
    },
    load(id) {
      if (off) return null
      const f = clean(id)
      if (/[?&](raw|url)\b/.test(id)) return null
      if (TOKENS.test(f)) { for (const x of look.files) this.addWatchFile(x); return `${tokensCss(look.base)}${lookCss(look)}` }
      if (RULES.test(f)) { for (const x of look.files) this.addWatchFile(x); return look.rules || null }
      if (COLOURS.test(f)) return coloursModule(look)
      if (PALETTE.test(f)) return paletteJs(look.tokens)
      return null
    },
    transform(code, id) {
      if (off || colour.identity) return null
      const f = clean(id)
      if (EXPLAIN.test(f)) {
        const c = Object.fromEntries(['bg', 'fg', 'fg-2', 'dim', 'accent', 'warn', 'ok', 'hair', 'hair-strong'].map((k) => [k, look.colours[k]]))
        return { code: `${code}\nObject.assign(TOKENS, ${JSON.stringify({ ...c, c0: look.colours.accent })});\n`, map: null }
      }
      // a picture inside a script: a small one that a component imports (a data address), or its text (?raw)
      // Vite writes a picture that holds text as base64
      const plain = (s) => colour.text(s).replace(/(data:image\/svg\+xml;base64,)([A-Za-z0-9+/]+=*)/g, (all, head, b) => {
        const svg = Buffer.from(b, 'base64').toString('utf8'), t = colour.text(svg)
        return t === svg ? all : head + Buffer.from(t).toString('base64')
      })
      if (f.endsWith('.svg')) { const t = plain(code); return t === code ? null : { code: t, map: null } }
      if (f.endsWith('.json') && f.startsWith(root)) { const t = colour.text(code); return t === code ? null : { code: t, map: null } }
      return null
    },
    writeBundle() { if (!off) recolourTree(outDir, look) },
    configureServer(server) {
      if (off) return
      server.middlewares.use((req, res, next) => {
        const at = decodeURIComponent((req.url ?? '').split('?')[0]), f = publicDir && /\.(svg|json)$/i.test(at) ? path.join(publicDir, at.replace(server.config.base, '/')) : null
        if (!f || colour.identity || !f.startsWith(publicDir) || !fs.existsSync(f)) return next()
        res.setHeader('content-type', f.endsWith('.svg') ? 'image/svg+xml' : 'application/json')
        res.end(colour.text(fs.readFileSync(f, 'utf8')))
      })
      // a look being written: each save is shown, and its rules (looks/<name>.css) when they are made or taken away
      const again = (file) => {
        if (!look.files.includes(file) && !look.files.includes(file.replace(/\.css$/, '.json'))) return
        try { look = loadLook(lookName(headmatter), { dirs }); colour = recolourer(look) } catch (e) { server.config.logger.error(e.message); return }
        server.moduleGraph.invalidateAll(); server.ws.send({ type: 'full-reload' })
      }
      for (const event of ['change', 'add', 'unlink']) server.watcher.on(event, again)
      server.watcher.add([...look.files, ...dirs.filter((d) => fs.existsSync(d))])
    },
  }
  return self
}
