import { NOTE } from './index.mjs'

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
