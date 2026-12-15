#!/usr/bin/env node
// A deck to try hex-board in, as a talk would use it: LPPM's stage options (bloom 0.42, exposure 1.1, vignette
// 0.7, film grain 0.012, the blue palette on a black ground), a slide with the board and its clicks, the slide
// after it with the photographs, and a slide that shows one tile and one photograph square on, at a known size,
// for check/fidelity.mjs.
//
//   node hex-board/check/deck.mjs <dir> [--team <talk dir>] [--ambient 0.35] [--tier N]
//
// <dir> must be a folder directly under packages/visuals (its `addons: [./]` is then the package); `.shot-*/` is
// git-ignored. Without --team the library's sample board stands (no one's face). With --team the talk's
// setup/team.ts, public/team/ and public/figures/students_*.jpg are linked in (not copied into git: the folder is
// ignored) and the board is the talk's people. Then: `npx slidev <dir>/slides.md --port 3391`.
import { mkdirSync, writeFileSync, copyFileSync, symlinkSync, existsSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { FLAT } from './flat.mjs'

const args = process.argv.slice(2)
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d }
const dir = resolve(args[0] && !args[0].startsWith('--') ? args[0] : '.shot-hexdev')
const team = opt('--team', null), ambient = Number(opt('--ambient', 0.35)), tier = opt('--tier', null)
const head = opt('--chart', 'test:chart'), wide = opt('--wide', 'test:wide')

mkdirSync(join(dir, 'public', 'data'), { recursive: true })
mkdirSync(join(dir, 'setup'), { recursive: true })

// the head-on station (flat.mjs): one tile and one photograph, each seen from where it is a known size
const space = {
  hero: 'start',
  stations: [
    { id: 'start', pos: [-300, 0, 0], look: { dist: 9, yaw: 0, pitch: 0, sway: 0 }, objects: [] },
    {
      id: 'team', pos: [0, 0, 0], look: { dist: 9.2, yaw: 0, pitch: 0, sway: 0 },
      objects: [
        { type: 'hex-board', name: 'team', pos: [0, 0, 0] },
        { type: 'photo-panel', name: 'photos', pos: [-2.07, 0, -16], src: team ? 'figures/students_cern.jpg' : 'test:wide', origin: [0.3, 0.65], breathe: [0.012, 53], slide: [-0.005, 0.0025, 71] },
        { type: 'photo-panel', name: 'photos', pos: [2.07, 0, -16], src: team ? 'figures/students_alice.jpg' : 'test:wide2', origin: [0.75, 0.55], delay: 0.6, breathe: [0.012, 59], slide: [0.005, -0.0025, 83] },
      ],
    },
    {
      id: 'flat', pos: [300, 0, 0], look: { dist: 9.2, yaw: 0, pitch: 0, sway: 0 },
      objects: [
        { type: 'hex-board', name: 'flat', pos: [0, 0, 0], board: '-', ...(opt('--sharp', null) != null ? { sharp: Number(opt('--sharp')) } : {}), size: Number(opt('--tile-size', FLAT.tile.size)), tilt: [0, 0], sway: [0, 0], photos: team ? 'team/' : '', tiles: [{ id: 'a', name: '', photo: head, pos: opt('--pos', '50% 40%'), zoom: Number(opt('--zoom', 1)), slot: [0, 0], from: 0 }], states: [{ year: 0 }] },
        { type: 'photo-panel', name: 'flatphoto', pos: [0, 0, -40], src: wide, ...(opt('--sharp', null) != null ? { sharp: Number(opt('--sharp')) } : {}), width: FLAT.panel.width * Number(opt('--panel-scale', 1)), height: FLAT.panel.height * Number(opt('--panel-scale', 1)), radius: 0, push: 0, breathe: [0, 53], slide: [0, 0, 71], wait: 0, fade: 0.2 },
      ],
    },
  ],
}
writeFileSync(join(dir, 'public', 'data', 'space.json'), JSON.stringify(space, null, 2) + '\n')

const steps = (o) => JSON.stringify({ team: 0, photos: 0, flat: 0, flatphoto: 0, ...o })
const sp = (o) => JSON.stringify({ sway: 0, dim: 0, ambient, ...o })
const md = `---
theme: default
colorSchema: dark
routerMode: hash
transition: none
aspectRatio: 16/9
title: hex-board check deck
addons:
  - slidev-addon-stage
  - ./
stage:
  space: data/space.json
  palette: { base: blue, bg: '#000206' }
  sound: false
  options: { reach: 30, nebula: 0.12, exposure: 1.1, vignette: 0.7, grain: 0.012, aberration: 0, bloom: 0.42, maxBufferWidth: 1920, density: 0.5 }
  motion: full
${tier != null ? `  tier: ${tier}\n` : ''}space: ${sp({ at: [0, 0, 0], dist: 9.2, yaw: 0, pitch: 0, ambient: 1 })}
steps: ${steps({})}
---

<!-- 1: the world alone, before the board -->

---
clicks: 6
space: ${sp({ at: [0, 0, 0], dist: 9.6, yaw: 0, pitch: 0 })}
steps: ${steps({ team: 1 })}
---

<StageSteps :set="{ team: 1 }" :clicks="{ 1: { team: 2 }, 2: { team: 3 }, 3: { team: 4 }, 4: { team: 5 }, 5: { team: 6 }, 6: { team: 7 } }" />
<div v-if="$clicks > 3" style="position: absolute; left: 2.2rem; top: 1.6rem; font-size: 1.9rem; font-weight: 700; color: #fff">{{ ['Spectroscopy', 'Detectors', 'Data'][$clicks - 4] }}</div>

---
space: ${JSON.stringify({ sway: 0, dim: 0, ambient, path: [[3.2, { at: [0, 0.025, -16], dist: 5.915, yaw: 0, pitch: 0 }]] })}
steps: ${steps({ team: 8, photos: 1 })}
---

<div style="position: absolute; left: 2.2rem; top: 1.4rem; font-size: 1.1rem; color: #cfe2ff"><b style="display: block; font-size: 3rem; line-height: 1; color: #fff">13</b>VU students at CERN, summer 2026</div>
<div style="position: absolute; right: 2.2rem; bottom: 1.6rem; font-size: 1.5rem; font-weight: 600; color: #fff">course · CERN · thesis</div>

---
space: ${sp({ at: [-300, 0, 0], dist: 9, yaw: 0, pitch: 0, ambient: 1 })}
steps: ${steps({})}
---

<!-- 4: away again -->

---
space: ${JSON.stringify({ sway: 0, dim: 0, ambient, path: [[0, { at: [300, 0, 0], dist: FLAT.tile.dist, yaw: 0, pitch: 0 }]] })}
steps: ${steps({ flat: 1 })}
---

<!-- 5: one tile square on, ${FLAT.tile.size} units wide from ${FLAT.tile.dist} -->

---
space: ${JSON.stringify({ sway: 0, dim: 0, ambient, path: [[0, { at: [300, 0, -40], dist: FLAT.panel.dist, yaw: 0, pitch: 0 }]] })}
steps: ${steps({ flatphoto: 1 })}
---

<!-- 6: one photograph square on, ${FLAT.panel.width} × ${FLAT.panel.height} from ${FLAT.panel.dist} -->
`
writeFileSync(join(dir, 'slides.md'), md)

const link = (from, to) => { if (existsSync(to)) rmSync(to, { recursive: true, force: true }); symlinkSync(from, to) }
if (team) {
  const t = resolve(team)
  copyFileSync(join(t, 'setup', 'team.ts'), join(dir, 'setup', 'team.ts'))
  link(join(t, 'public', 'team'), join(dir, 'public', 'team'))
  link(join(t, 'public', 'figures'), join(dir, 'public', 'figures'))
  writeFileSync(join(dir, 'setup', 'main.ts'), `// the talk's people into the board, as the talk's own setup does
import { registerBuilder } from 'slidev-addon-stage'
import { installVisuals } from '../../index.js'
import { members, openSlots, openFrom } from './team'

export default () => {
  installVisuals(registerBuilder, { only: ['hex-board'], options: { 'hex-board': { boards: { team: {
    tiles: members, open: openSlots, openFrom, photos: 'team/',
    states: [{ year: 2024 }, { year: 2025 }, { year: 2026 }, { year: 2027 },
      { year: 2027, focus: ['mindaugas', 'adam', 'olegas', 'ruta', 'sarunas', 'anni', 'guste', 'dominykas', 'meda', 'neilas'] },
      { year: 2027, focus: ['augustas', 'ramunas', 'margarita', 'eliza'] },
      { year: 2027, focus: ['mindaugas', 'olegas', 'adam', 'dominykas'] },
      { year: 2027, part: true }],
  } } } } })
}
`)
} else {
  for (const f of ['setup/main.ts', 'setup/team.ts']) rmSync(join(dir, f), { force: true })
  for (const f of ['public/team', 'public/figures']) rmSync(join(dir, f), { recursive: true, force: true })
}
console.log(`deck → ${dir}/slides.md (${team ? 'the talk’s people' : 'the sample board'}): slides 1 away, 2 the board (6 clicks), 3 the photographs, 4 away, 5 a tile square on, 6 a photograph square on`)
