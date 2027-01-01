import { NOTE } from './note.mjs'

export const paletteJs = ({ dark, light, font, figure: f }) => {
  const obj = (o) => `{\n${Object.entries({ ...o }).map(([k, v]) => `  ${/-/.test(k) ? `'${k}'` : k}: '${v}',`).join('\n')}\n}`
  return `// ${NOTE}
// Colours for 3D scenes and drawn figures, by token: new THREE.Color(DARK.c1), or hex(DARK.c1) for a number.
export const DARK = ${obj(dark)}
export const LIGHT = ${obj(light)}
export const SERIES = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']
export const hex = (c) => parseInt(c.slice(1), 16)
// Figure text and ticks in px of the 980 px slide, as in the static figures.
export const LOOK = {
  font: ${JSON.stringify(font.figure)},
  tick: ${f.text * f.pxPerPt}, name: ${f.axisLabel * f.pxPerPt}, tickLen: ${f.tickMajor * f.pxPerPt}, tickOff: ${f.key.tickOff}, nameOff: ${f.key.nameOff},
}
`
}

// look/colours.js: the same names in Node and in a deck (look/vite.mjs answers there with the look's own values).
export const coloursJs = ({ dark, code, diagram }) => {
  const obj = (o) => `{\n${Object.entries({ ...o }).map(([k, v]) => `  ${/-/.test(k) ? `'${k}'` : k}: ${JSON.stringify(v)},`).join('\n')}\n}`
  const ref = (k, v) => `var(--code-${k}, ${v})`
  return `// ${NOTE}
// The colours of a look for the setup files of a deck (Shiki, Mermaid, Monaco), where CSS variables do not always reach.
// In the browser the look's plugin (look/vite.mjs) answers this import with the look's values. Node reads this file: Shiki
// colours static code there, so \`code\` is given as variables that the look sets, with the base value behind them.
export const look = ''
export const css = ''
export const classes = []
export const colours = ${obj({ ...dark, ...diagram })}
export const code = ${obj(Object.fromEntries(Object.entries({ ...code, accent: dark.accent, dim: dark.dim }).map(([k, v]) => [k, ref(k, v)])))}
`
}
