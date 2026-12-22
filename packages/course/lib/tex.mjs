// Small helpers for TeX strings.
import katex from 'katex'

/** The tokens of a formula; braces around a single token are dropped, so that r_{0} and r_0 are the same. */
export function tokens(tex) {
  const t = String(tex).match(/\\[A-Za-z]+|\\.|[^\s]/g) ?? [], out = []
  for (const x of t) {
    out.push(x)
    if (x === '}' && out.at(-3) === '{') out.splice(-3, 3, out.at(-2))
  }
  return out
}

export const has = (all, part) => part.length > 0 && all.some((_, i) => part.every((x, k) => all[i + k] === x))

/** null if KaTeX can set the formula, else { undefined: '\\foo' } or { message } */
export function texError(tex, macros = {}) {
  try { katex.renderToString(tex, { throwOnError: true, displayMode: true, strict: 'ignore', macros: { ...macros } }); return null }
  catch (e) {
    const m = /Undefined control sequence: (\\[A-Za-z]+|\\.)/.exec(e.message)
    return m ? { undefined: m[1] } : { message: e.message.replace(/^KaTeX parse error: /, '') }
  }
}
