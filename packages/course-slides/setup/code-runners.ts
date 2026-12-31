// Slidev code-runners setup: route matplotlib figures into the runner output,
// and show tracebacks the way plain Python prints them.
//
// The `python`/`py` runners come from slidev-addon-python-runner (Pyodide).
// That runner relays only stdout/stderr. `plt.show()` under Pyodide's
// matplotlib backend draws the figure into a DOM node appended to
// `document.pyodideMplTarget`, falling back to `document.body` — which in
// Slidev's fixed-viewport layout sits below the slide frame, so the plot
// renders but is never visible.
//
// Each run gets a fresh container that becomes the figure target and is
// returned as an `element` output, which Slidev mounts inside
// `.slidev-runner-output`. Figure chrome and sizing are the theme's
// (.slidev-python-figures, presentation-style's styles/monaco.css).
//
// Slidev runs the code-runner setups in the order of its roots (the theme,
// the addons, the deck) and Object.assign()s each one's runners into one map;
// in which order this addon and slidev-addon-python-runner come is not fixed
// (Slidev resolves the addons concurrently). So `python` and `py` are made
// accessors of the map (wrapRunners): whichever setup sets them, before or
// after this one, sets the runner that is wrapped, and reading them gives the
// wrapped runner. A deck's own setup that sets `python` is wrapped the same way.
//
// No @slidev/types import (not hoisted under pnpm); the setup is a plain
// function, same as setup/shiki.ts. `vue` is deduped by Slidev.
import { toValue } from 'vue'

type Runner = (code: string, ctx: unknown) => Promise<unknown>

// An error arrives as one red line per traceback line, and Pyodide's
// traceback holds frames of its own machinery (`File "/lib/python3…/_pyodide/
// …"`) next to the student's code (`File "<exec>"`). Show what plain Python
// would: drop every frame in Pyodide's `_pyodide` package (the `File` line
// and the indented source / `^^^` lines under it), in each traceback of a
// chained error, and the `PythonError: ` prefix of the first line. Frames in
// library code (numpy, pandas) stay, as in plain Python.
export function trimTraceback(items: any[]) {
  const red = (it: any) => it && it.class === 'text-red' && typeof it.text === 'string'
  const out: any[] = []
  let skipping = false
  let first = true
  for (const it of items) {
    if (!red(it)) {
      out.push(it)
      continue
    }
    const text: string = it.text
    if (/^\s+File "[^"]*\/_pyodide\//.test(text)) {
      skipping = true
      continue
    }
    // a skipped frame's own lines are indented deeper than `  File`
    if (skipping && /^\s{4,}/.test(text))
      continue
    skipping = false
    out.push(first ? { ...it, text: text.replace(/^PythonError:\s*/, '') } : it)
    first = false
  }
  // the message ends in a newline: no empty red rows under it
  while (out.length && red(out[out.length - 1]) && !out[out.length - 1].text.trim())
    out.pop()
  return out
}

// The runner with the figure target and the trimmed traceback around `base`.
export function withFigures(base: Runner): Runner {
  return async (code, ctx) => {
    const figures = document.createElement('div')
    figures.className = 'slidev-python-figures'
    ;(document as any).pyodideMplTarget = figures

    const outputs = await base(code, ctx)
    // The addon returns a reactive getter (stdout lines arrive while the code
    // runs); keep it lazy so Slidev re-renders as lines are appended. The
    // container is always included — matplotlib appends into it later, and an
    // empty container is hidden by CSS.
    return () => {
      const items = toValue(outputs as any)
      return [...trimTraceback(Array.isArray(items) ? items : [items]), { element: figures }]
    }
  }
}

const WRAPPED = Symbol.for('slidev-addon-course:python')

// `python` and `py` of the runners' map as accessors: set, they keep the
// runner given; read, they give it wrapped (one wrapper per runner). The
// runner set last wins for both, as with plain properties.
export function wrapRunners(runners: Record<string, Runner>) {
  if ((runners as any)[WRAPPED])
    return
  let base: Runner | undefined = runners.python ?? runners.py
  let wrapped: Runner | undefined
  const get = () => {
    if (!base)
      return undefined
    wrapped ??= withFigures(base)
    return wrapped
  }
  const set = (r: Runner) => {
    if (r === wrapped || r === base)
      return
    base = r
    wrapped = undefined
  }
  for (const key of ['python', 'py'])
    Object.defineProperty(runners, key, { get, set, enumerable: true, configurable: true })
  Object.defineProperty(runners, WRAPPED, { value: true })
}

export default function setup(runners: Record<string, Runner>) {
  wrapRunners(runners)
  return {}
}
