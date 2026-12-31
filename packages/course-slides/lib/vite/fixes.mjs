// Two fixes of other packages' code, made at build time (and in `slidev dev`) by a Vite transform, so a deck needs no
// pnpm patch. Each rewrites exactly the text of the version it was written for; when the module is loaded and that text
// is not in it (another version), the build stops with a message that says so, instead of shipping the old behaviour.
//
//   runnerLines   slidev-addon-python-runner 0.1.3, setup/code-runners.ts: each print() on its own line, no blank line
//                 after every piece of output; what is left in the buffer after the last newline is flushed at the end
//                 of a run (it opened the next block's output).
//   countdown     @slidev/client 53.0.0, composables/useTimer.ts: the presenter's countdown past its end reads "-2:05",
//                 not "-1:-3:-5" (a minus on every field).
//
// Both were pnpm patches of the data analysis course (patches/slidev-addon-python-runner@0.1.3.patch,
// patches/@slidev__client@53.0.0.patch); test/fixes.test.mjs checks that each transform gives the patched file.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const runnerLines = {
  name: 'runner-lines',
  package: 'slidev-addon-python-runner',
  file: 'setup/code-runners.ts',
  version: '0.1.3',
  edits: [
    {
      from: `      const text = decoder.decode(buffer)
      for (const line of text.split('\\n')) {
        texts.value[texts.value.length - 1] += line
        texts.value.push('')
      }
`,
      to: `      // The first piece continues the open line; every '\\n' starts a new one.
      // (Upstream pushed a line after EVERY piece, so each print() left an
      // extra blank line and output read double-spaced.)
      const [first, ...rest] = decoder.decode(buffer, { stream: true }).split('\\n')
      texts.value[texts.value.length - 1] += first
      for (const line of rest) texts.value.push(line)
`,
    },
    {
      from: `      }
    });
    return () => [
      ...texts.value.map(text => ({ text, highlightLang: 'ansi' })),
`,
      to: `      }
    }).finally(() => {
      // stdout is line-buffered (isatty): text after the last newline
      // (\`print(x, end="")\`, output before an exception) would otherwise
      // stay in the buffer and open the NEXT block's output
      try {
        pyodide.runPython('import sys\\nsys.stdout.flush()\\nsys.stderr.flush()')
      } catch {}
    });
    // the last entry is the still-open line: drop it while it is empty
    return () => [
      ...texts.value.filter((text, i, all) => text || i < all.length - 1)
        .map(text => ({ text, highlightLang: 'ansi' })),
`,
    },
  ],
}

export const countdown = {
  name: 'countdown',
  package: '@slidev/client',
  file: 'composables/useTimer.ts',
  version: '53.0.0',
  edits: [
    {
      from: `    const total = mode.value === 'countdown'
      ? duration.value * 1000 - passedMs.value
      : passedMs.value
`,
      to: `    const signed = mode.value === 'countdown'
      ? duration.value * 1000 - passedMs.value
      : passedMs.value
    // Past its end a countdown goes negative: show the overtime as "-2:05",
    // not a minus on every field ("-1:-3:-5").
    const sign = signed < 0 ? '-' : ''
    const total = Math.abs(signed)
`,
    },
    {
      from: `    const ms = Math.floor(total % 1000 / 100).toString()

    return {
`,
      to: `    const ms = Math.floor(total % 1000 / 100).toString()
    if (h)
      h = sign + h
    else
      min = sign + min

    return {
`,
    },
  ],
}

export const FIXES = [runnerLines, countdown]

const posix = (id) => id.split('?')[0].replace(/\\/g, '/')

/** The fix whose module this is, or null. */
export function fixFor(id, fixes = FIXES) {
  const path = posix(id)
  return fixes.find((f) => path.endsWith(`/node_modules/${f.package}/${f.file}`) || path.endsWith(`/${f.package}/${f.file}`)) ?? null
}

/** The version in the package.json of the package the module belongs to (null when not found). */
export function versionOf(id, fix) {
  const path = posix(id)
  const file = join(path.slice(0, path.length - fix.file.length - 1), 'package.json')
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).version ?? null : null
  } catch {
    return null
  }
}

export class FixError extends Error {}

/** The module's code with the fix made; throws FixError when a piece of the text it rewrites is not there once. */
export function applyFix(fix, code, version = null) {
  let out = code
  fix.edits.forEach((e, i) => {
    const at = out.indexOf(e.from)
    const again = at < 0 ? -1 : out.indexOf(e.from, at + 1)
    if (at < 0 || again >= 0) {
      const seen = version ? `${version}` : 'an unknown version'
      throw new FixError(
        `slidev-addon-course: the "${fix.name}" fix of ${fix.package}/${fix.file} was written for ${fix.package} ${fix.version}, `
        + `and this is ${seen}: piece ${i + 1} of ${fix.edits.length} of the text it rewrites is ${at < 0 ? 'not in the file' : 'in it more than once'}. `
        + `Pin ${fix.package} to ${fix.version}, or update the fix in slidev-addon-course (lib/vite/fixes.mjs) for the new version `
        + `(or drop it, if that version does this itself).`,
      )
    }
    out = out.slice(0, at) + e.to + out.slice(at + e.from.length)
  })
  return out
}

/** The Vite plugin: before any other transform, rewrite each fixed module; stop the build on a text not found. */
export function fixesPlugin(fixes = FIXES) {
  return {
    name: 'slidev-addon-course:fixes',
    enforce: 'pre',
    transform(code, id) {
      const fix = fixFor(id, fixes)
      if (!fix) return null
      try {
        return { code: applyFix(fix, code, versionOf(id, fix)), map: null }
      } catch (e) {
        if (e instanceof FixError) this.error(e.message)
        throw e
      }
    },
  }
}
