// Small helpers for TeX strings.
import katex from 'katex'

export const tokens = (tex) => String(tex).match(/\\[A-Za-z]+|\\.|[^\s]/gu) ?? []

// commands whose argument is a word, a unit or a name, not symbols
const WORD = /^\\(text[a-z]*|mbox|operatorname|begin|end|label|tag|ref|eqref|boldsymbol|bm|math(rm|bf|it|sf|tt|bb|cal|frak|scr|normal))$/
const SWITCH = { '\\rm': '\\mathrm', '\\bf': '\\mathbf', '\\it': '\\mathit', '\\sf': '\\mathsf', '\\tt': '\\mathtt', '\\cal': '\\mathcal' }

/**
 * A formula as a list of atoms { base, inner?, sub?, sup? }. Each part is again such a list, so p^2_T, p_T^2 and
 * p_{T}^{2} are the same. \mathrm{…}, \text{…} and the like are one atom.
 */
export function atoms(tex) {
  const t = tokens(tex)
  let i = 0
  const raw = () => { // the argument of a word command, as text
    if (t[i] === '*') i++
    if (t[i] !== '{') return t[i++] ?? ''
    let depth = 0, s = ''
    do { if (t[i] === '{') depth++; else if (t[i] === '}') depth--; s += t[i++] } while (depth && i < t.length)
    return s.slice(1, -1)
  }
  const single = () => {
    const x = t[i++]
    if (x === undefined) return []
    if (x === '{') { const l = list(); i++; return l }
    return [WORD.test(x) ? { base: `${x}{${raw()}}` } : { base: x }]
  }
  const list = () => {
    const out = []
    while (i < t.length && t[i] !== '}') {
      const x = t[i]
      if (SWITCH[x]) { i++; let s = ''; while (i < t.length && t[i] !== '}') s += t[i++]; out.push({ base: `${SWITCH[x]}{${s}}` }) }
      else if (x === '_' || x === '^' || x === "'") {
        i++
        if (!out.length) out.push({ base: '' })
        const k = x === '_' ? 'sub' : 'sup', a = out.at(-1)
        a[k] = [...(a[k] ?? []), ...(x === "'" ? [{ base: '\\prime' }] : single())]
      } else if (x === '{') {
        const l = single()
        out.push(l.length === 1 && !l[0].sub && !l[0].sup ? l[0] : { base: '{}', inner: l })
      } else out.push(...single())
    }
    return out
  }
  const all = []
  while (i < t.length) { all.push(...list()); i++ } // a stray } ends a list, not the formula
  return all
}

const text = (l) => l && l.map((a) => a.base + (a.inner ? `{${text(a.inner)}}` : '') + (a.sub ? `_{${text(a.sub)}}` : '') + (a.sup ? `^{${text(a.sup)}}` : '')).join(' ')

/** Is the symbol typed somewhere in the formula? Its index must be the same; it may carry a power or a prime. */
export function typed(all, part) {
  if (!all?.length || !part.length) return false
  const same = (a, b) => a.base === b.base && text(a.inner) === text(b.inner) && text(a.sub) === text(b.sub) && (!b.sup || text(a.sup) === text(b.sup))
  return all.some((a, i) => part.every((b, k) => all[i + k] && same(all[i + k], b)) || typed(a.inner, part) || typed(a.sub, part) || typed(a.sup, part))
}

const render = (tex, macros, output) => katex.renderToString(tex, { throwOnError: true, displayMode: true, strict: 'ignore', output, macros: { ...macros } })

/** null if KaTeX can set the formula, else { undefined: '\\foo' } or { message } */
export function texError(tex, macros = {}) {
  try { render(tex, macros, 'html'); return null }
  catch (e) {
    const m = /Undefined control sequence: (\\[A-Za-z]+|\\.)/.exec(e.message)
    return m ? { undefined: m[1] } : { message: e.message.replace(/^KaTeX parse error: /, '') }
  }
}

/** What is seen of a formula, whatever way it is written; undefined if it does not compile. */
export function printed(tex, macros = {}) {
  try { return render(tex, macros, 'mathml').replace(/<annotation[\s\S]*?<\/annotation>/g, '').replace(/<mrow>(<(m[ion])\b[^>]*>[^<]*<\/\2>)<\/mrow>/g, '$1').replace(/ [lr]space="[^"]*"/g, '') } catch { return undefined }
}

// names that LaTeX has and KaTeX does not know
const LATEX = new Set(`L l O o AA aa AE ae OE oe SS ss i j P S c d b k r H u v t dag ddag pounds copyright time year month day today date title author thanks part chapter section
subsection paragraph appendix ref pageref label cite bibitem caption footnote item par end begin input include box copy number mark insert fam font char skip count dimen toks write read output show the
language wd ht dp sp sb hss vss hfil vfil hfill vfill hbox vbox vtop line lines page columns width height depth leaders kern vskip hskip relax if else fi or ifx def let gdef edef newcommand
renewcommand special jobname name index glossary linewidth textwidth textheight columnwidth baselineskip parindent parskip smash strut null noindent indent break penalty raise lower message meaning
string uppercase lowercase vector cases matrix star obeyspaces space root of joinrel arraystretch tabcolsep fbox frame makebox mbox savebox usebox verb put circle oval multiput`.split(/\s+/))
export const isTexCommand = (macro) => LATEX.has(macro.slice(1)) || texError(macro)?.undefined !== macro
