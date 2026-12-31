// The scene cores <VisualCore id="…"> can mount: one lazy import per core, so a deck's build carries a core only in
// the chunk of the slide that shows it, and what each core's talk wrapper (outreach_talks components/<Name>Scene.vue,
// MasterTalk at rc.11) gave it besides the canvas. index.js CORES lists the same ids with their versions and entries;
// it is not imported here, since index.js imports every stage builder: ENTRIES repeats the entry names, and
// test/core-mount.test.mjs holds them to CORES and to each core's visual.json.
//
//   coreOf(id) → { id, entry, float, veil, sound, load({ sound }) → Promise<{ create, defaults }> }
//   CORE_IDS   the ids
//
// The extras, from the wrappers:
//   float  pet-ring needs float (or half-float) colour targets: without them, the picture (PetScene checked first)
//   veil   timepix darkens two corners of the screen through an element it is given (TimepixScene's .scene-veil)
//   sound  timepix, touch, trigger and web take a `sound` option (default true); pet-ring's sound is its `onHit`,
//          a tick per pair of crystals through kit/sound.js (PetScene's freq 2900, gain 0.035, decay 0.025, pan x·1.6)
const ENTRIES = {
  'bragg-peak': 'createBraggScene', 'cloud-chamber': 'createCloudChamberScene', dipole: 'createDipoleScene',
  'magnetic-tracks': 'createMagneticTracksScene', 'pet-ring': 'createPetScene', 'spectral-xray': 'createSpectralXrayScene',
  timepix: 'createTimepixScene', touch: 'createTouchScene', trigger: 'createTriggerScene', web: 'createWebScene',
}
const LOADERS = {
  'bragg-peak': () => import('../../bragg-peak/bragg-peak.js'),
  'cloud-chamber': () => import('../../cloud-chamber/cloud-chamber.js'),
  dipole: () => import('../../dipole/dipole.js'),
  'magnetic-tracks': () => import('../../magnetic-tracks/magnetic-tracks.js'),
  'pet-ring': () => import('../../pet-ring/pet-ring.js'),
  'spectral-xray': () => import('../../spectral-xray/spectral-xray.js'),
  timepix: () => import('../../timepix/timepix.js'),
  touch: () => import('../../touch/touch.js'),
  trigger: () => import('../../trigger/trigger.js'),
  web: () => import('../../web/web.js'),
}

const petHit = async () => {
  const { tick } = await import('../../kit/sound.js')
  return { onHit: (x) => tick({ freq: 2900, gain: 0.035, decay: 0.025, pan: x * 1.6 }) }
}
const takesSound = async ({ sound }) => ({ sound })
const EXTRAS = {
  'pet-ring': { float: true, sound: true, defaults: async ({ sound }) => (sound ? petHit() : {}) },
  timepix: { veil: true, sound: true, defaults: takesSound },
  touch: { sound: true, defaults: takesSound },
  trigger: { sound: true, defaults: takesSound },
  web: { sound: true, defaults: takesSound },
}

export const CORE_IDS = Object.keys(LOADERS)
export { LOADERS, ENTRIES }

export function coreOf(id) {
  const loader = LOADERS[id]
  if (!loader) throw new Error(`<VisualCore>: no scene core '${id}' (the cores: ${CORE_IDS.join(', ')})`)
  const x = EXTRAS[id] || {}
  return {
    id, entry: ENTRIES[id], float: !!x.float, veil: !!x.veil, sound: !!x.sound,
    async load({ sound = true } = {}) {
      const mod = await loader()
      const create = mod[ENTRIES[id]]
      if (typeof create !== 'function') throw new Error(`${id}: the module has no ${ENTRIES[id]}`)
      return { create, defaults: x.defaults ? await x.defaults({ sound }) : {} }
    },
  }
}
