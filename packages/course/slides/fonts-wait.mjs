// How long a gate waits for the page's fonts before it measures or photographs a slide.
// A fresh page of a stage deck keeps document.fonts "loading" for 13–18 s while the stage starts
// (course deck 01, L01d, 31 Dec 2026): with 4 s, the first slide of each page was measured in
// one face and photographed in another. The first slide of a page waits up to FONTS_FRESH_MS;
// a later slide of the same page, whose fonts are mostly in, up to FONTS_MS.
export const FONTS_FRESH_MS = 30000
export const FONTS_MS = 4000

/** In the page (page.evaluate(fontsSettled, cap)): wait for document.fonts.ready, at most cap ms; its status then. */
export function fontsSettled(cap) {
  return Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, cap))]).then(() => document.fonts.status)
}
