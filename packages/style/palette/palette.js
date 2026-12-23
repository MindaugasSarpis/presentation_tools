// Generated from tokens.json by "presentation-style build": change the value there.
// Colours for 3D scenes and drawn figures, by token: new THREE.Color(DARK.c1), or hex(DARK.c1) for a number.
export const DARK = {
  bg: '#050507',
  fg: '#f2f5f9',
  'fg-2': '#c3ccd8',
  dim: '#8b97a6',
  accent: '#7dd3fc',
  hair: 'rgba(139, 151, 166, 0.18)',
  'hair-strong': 'rgba(139, 151, 166, 0.34)',
  panel: 'rgba(255, 255, 255, 0.018)',
  warn: '#fbbf24',
  ok: '#2dd4bf',
  c1: '#7dd3fc',
  c2: '#fb9584',
  c3: '#8ff2b0',
  c4: '#8a8cfe',
  c5: '#62b4e4',
  c6: '#c79412',
}
export const LIGHT = {
  bg: '#ffffff',
  fg: '#1a1a1a',
  dim: '#666666',
  accent: '#0b5c8a',
  warn: '#b85e13',
  ok: '#005e50',
  c1: '#0b5c8a',
  c2: '#a8442a',
  c3: '#2f7048',
  c4: '#6963ec',
  c5: '#1b179c',
  c6: '#5a3700',
}
export const SERIES = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']
export const hex = (c) => parseInt(c.slice(1), 16)
// Figure text and ticks in px of the 980 px slide, as in the static figures.
export const LOOK = {
  font: "'Figure Serif', 'STIX Two Text', 'Times New Roman', serif",
  tick: 13.75, name: 15.625, tickLen: 6.25, tickOff: 13, nameOff: 34,
}
