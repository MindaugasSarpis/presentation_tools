// The figures' look (presentation-style, figure-look.css) must stand once in a built deck. A course that keeps its own copy and
// imports it in a component gets a second one after the demo kit's rules, which then loses its ties: labels turned white on two
// slides of the data analysis course, with every gate green (review M6, 1 Jan 2027).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** What is wrong, or null. `dir`: a built deck. */
export function doubledLook(dir) {
  let n = 0
  for (const f of readdirSync(dir, { recursive: true })) if (f.endsWith('.css')) n += readFileSync(join(dir, f), 'utf8').split('.ixf-tl{').length - 1
  return n > 1 ? `figure-look.css is in the deck ${n} times: the theme loads it, so delete the course's own copy and its imports` : null
}
