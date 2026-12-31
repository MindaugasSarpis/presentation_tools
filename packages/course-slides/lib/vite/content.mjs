// The deck's own content that the addon's components read, found in the deck's folder (Slidev's userRoot, the folder of
// the entry .md) without a relative import out of the package:
//
//   virtual:course-datasets   the registry <DataCard> reads: <deck folder>/datasets.json, or the file the headmatter
//                             key `courseDatasets` names (relative to the deck folder). Missing: an empty registry
//                             (each <DataCard> then says which entry is missing) and a warning.
//   virtual:course-data       the demos' data files for useData(): `export default { <name>: () => import(<file>) }`
//                             for each <deck folder>/<courseData>/<name>.json (`courseData` default "data"), and
//                             `export const folder` (the folder as the headmatter names it). Each file is its own
//                             lazy chunk. Under `slidev dev` a file added or removed reloads the page.
import { existsSync, readdirSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'

export const DATASETS_ID = 'virtual:course-datasets'
export const DATA_ID = 'virtual:course-data'
const MISSING = '\0virtual:course-datasets'
const DATA = '\0virtual:course-data'

export function contentPaths(root, headmatter = {}) {
  const at = (p) => (isAbsolute(p) ? p : resolve(root, p))
  const folder = String(headmatter.courseData ?? 'data')
  return { datasets: at(String(headmatter.courseDatasets ?? 'datasets.json')), data: at(folder), folder }
}

/** The source of virtual:course-data for the files in `dir`. */
export function dataModule(dir, folder) {
  const names = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []
  const rows = names.map((f) => `  ${JSON.stringify(f.slice(0, -5))}: () => import(${JSON.stringify(join(dir, f).replace(/\\/g, '/'))}),`)
  return `export const folder = ${JSON.stringify(folder)}\nexport default {\n${rows.join('\n')}\n}\n`
}

export function courseContent({ root, headmatter = {} }) {
  const paths = contentPaths(root, headmatter)
  let warned = false
  return {
    name: 'slidev-addon-course:content',
    resolveId(id) {
      if (id === DATASETS_ID) return existsSync(paths.datasets) ? paths.datasets : MISSING
      if (id === DATA_ID) return DATA
      return null
    },
    load(id) {
      if (id === MISSING) {
        if (!warned) {
          warned = true
          this.warn(`slidev-addon-course: no datasets registry at ${relative(root, paths.datasets) || paths.datasets}: <DataCard> finds no entry (headmatter key courseDatasets)`)
        }
        return 'export default {}\n'
      }
      if (id === DATA) return dataModule(paths.data, paths.folder)
      return null
    },
    configureServer(server) {
      server.watcher.add(paths.data)
      const changed = (file) => {
        if (!file.startsWith(paths.data) || !file.endsWith('.json')) return
        const mod = server.moduleGraph.getModuleById(DATA)
        if (mod) {
          server.moduleGraph.invalidateModule(mod)
          server.ws.send({ type: 'full-reload' })
        }
      }
      server.watcher.on('add', changed)
      server.watcher.on('unlink', changed)
    },
  }
}
