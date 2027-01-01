// How long a gate waits for a slide's fonts before it measures or photographs it.
// document.fonts.ready alone is no wait on a fresh page: no face has been asked for yet, so it resolves at once (course
// deck 01, 1 Jan 2027: at 0 ms with 0 of 74 faces loaded; the stage's page asks about 1 s later, and they take 14–23 s).
// The slide was then measured in one face and photographed in another. So the faces of the slide's own text are asked
// for (document.fonts.load), then waited for: up to FONTS_FRESH_MS on the first slide of a page, FONTS_MS on a later one.
// The course's scripts/check-slides.mjs has the same wait since its e8374656.
export const FONTS_FRESH_MS = 30000
export const FONTS_MS = 4000

/**
 * In the page: page.evaluate(fontsSettled, { slide, cap }). Asks for every face the text of slide no. `slide` uses (the
 * whole page if that slide is not there) and waits for them at most `cap` ms.
 * Returns 'loaded', 'loading' (the cap ended the wait) or 'failed' (a face could not be fetched).
 */
export async function fontsSettled({ slide, cap }) {
  const root = document.querySelector(`.slidev-page[data-slidev-no="${slide}"]`) || document.body
  const faces = new Map()  // font shorthand → the characters set in it (a face can be split by unicode-range)
  for (const e of [root, ...root.querySelectorAll('*')]) {
    const text = [...e.childNodes].filter((c) => c.nodeType === 3).map((c) => c.nodeValue).join('').trim()
    if (!text || e.tagName === 'STYLE' || e.tagName === 'SCRIPT') continue
    const cs = getComputedStyle(e), font = `${cs.fontStyle} ${cs.fontWeight} 16px ${cs.fontFamily}`
    if (!faces.has(font)) faces.set(font, new Set())
    for (const ch of text) faces.get(font).add(ch)
  }
  let failed = false
  const asked = [...faces].map(([font, chars]) => document.fonts.load(font, [...chars].join('')).catch(() => { failed = true }))
  const loaded = Promise.all(asked).then(() => document.fonts.ready).then(() => (failed ? 'failed' : 'loaded'))
  return Promise.race([loaded, new Promise((r) => setTimeout(r, cap, 'loading'))])
}

/** The fonts that drew the own text of the elements an XPath finds (default: those marked data-font-check), a list for each piece
 *  of text in the order of the page: [[{ familyName, glyphCount, isCustomFont }]]. A piece of spaces only is no node to DevTools
 *  and is left out; `isPiece` counts alike. Asked of an element, DevTools counts the text of the elements inside it too. */
export const isPiece = (text) => /[^ \t\r\n]/.test(text)   // XPath's normalize-space()
export async function textFonts(cdp, elements = '//*[@data-font-check]') {
  await cdp.send('DOM.getDocument', { depth: 0 })
  const { searchId, resultCount } = await cdp.send('DOM.performSearch', { query: `${elements}/text()[normalize-space()]` })
  try {
    if (!resultCount) return []
    const { nodeIds } = await cdp.send('DOM.getSearchResults', { searchId, fromIndex: 0, toIndex: resultCount }), out = []
    for (const nodeId of nodeIds) out.push((await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts)
    return out
  } finally { await cdp.send('DOM.discardSearchResults', { searchId }) }
}

/** The fonts of each marked element's own text. Element i carries data-font-check="i" and has marked[i].parts pieces. Each is asked
 *  for by itself: with a bold word in a line, the pieces of the page come as line, word, line, and the elements as line, word.
 *  null when an element has another number of pieces than when it was marked: the slide was drawn again in between. */
export async function ownFonts(cdp, marked) {
  const out = []
  for (const [i, m] of marked.entries()) {
    const pieces = await textFonts(cdp, `//*[@data-font-check="${i}"]`)
    if (pieces.length !== m.parts) return null
    out.push(pieces.flat())
  }
  return out
}

/**
 * Marks elements, then reads them by DevTools, and does both again when a slide that draws itself once more (the fit pass, a
 * demo) has thrown some of them away in between: "Could not find node with given id", or fewer read than marked. `read` is
 * null when that happens `tries` times in a row. Any other error is the caller's.
 */
export async function readMarked({ mark, read, pause = async () => {}, tries = 5 }) {
  let marked = []
  for (let t = 0; t < tries; t++) {
    if (t) await pause()
    marked = await mark()
    const got = await read(marked).catch((e) => { if (/Could not find node|No node with given id/i.test(e.message)) return null; throw e })
    if (got?.length === marked.length) return { marked, read: got }
  }
  return { marked, read: null }
}
