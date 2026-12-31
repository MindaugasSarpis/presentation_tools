// slidev-addon-visuals: the talks' visuals, one folder each (<id>/visual.json, builder.js, bake/,
// golden/). As an addon (`addons: [slidev-addon-stage, slidev-addon-visuals]`) its setup/main.ts
// registers every builder below before the stage boots, and its vite.config.js serves each
// visual's data at visual-data/. A deck that wants only some, or an event for lhcb-shaded, calls
// the installers itself from its own setup/main.ts.
import { install as lisModule, VERSION as lisModuleVersion } from './lis-module/builder.js'
import { install as globe, VERSION as globeVersion } from './globe/builder.js'
import { install as lhcbShaded, VERSION as lhcbShadedVersion } from './lhcb-shaded/builder.js'
import { install as pentaquark, VERSION as pentaquarkVersion } from './pentaquark/builder.js'
import { install as pentaquarkInteriors, VERSION as pentaquarkInteriorsVersion } from './pentaquark-interiors/builder.js'
import { install as accelChain, VERSION as accelChainVersion } from './accel-chain/builder.js'
import { install as lhcFccRings, VERSION as lhcFccRingsVersion } from './lhc-fcc-rings/builder.js'
import { install as pentaquarkChannels, VERSION as pentaquarkChannelsVersion } from './pentaquark-channels/builder.js'
import { install as augustasFlow, VERSION as augustasFlowVersion } from './augustas-flow/builder.js'
import { install as cosmos, VERSION as cosmosVersion } from './cosmos/builder.js'
import { install as hexBoard, VERSION as hexBoardVersion } from './hex-board/builder.js'
import { install as lhcCollision, VERSION as lhcCollisionVersion } from './lhc-collision/builder.js'
import { install as packetStream, VERSION as packetStreamVersion } from './packet-stream/builder.js'
import { install as siteThreads, VERSION as siteThreadsVersion } from './site-threads/builder.js'
import { install as spark, VERSION as sparkVersion } from './spark/builder.js'
import { install as piles, VERSION as pilesVersion } from './piles/builder.js'

export const VISUALS = {
  'lis-module': { install: lisModule, version: lisModuleVersion },
  globe: { install: globe, version: globeVersion },
  'lhcb-shaded': { install: lhcbShaded, version: lhcbShadedVersion },
  pentaquark: { install: pentaquark, version: pentaquarkVersion },
  'pentaquark-interiors': { install: pentaquarkInteriors, version: pentaquarkInteriorsVersion },
  'accel-chain': { install: accelChain, version: accelChainVersion },
  'lhc-fcc-rings': { install: lhcFccRings, version: lhcFccRingsVersion },
  'pentaquark-channels': { install: pentaquarkChannels, version: pentaquarkChannelsVersion },
  'augustas-flow': { install: augustasFlow, version: augustasFlowVersion },
  'cosmos': { install: cosmos, version: cosmosVersion },
  'hex-board': { install: hexBoard, version: hexBoardVersion },
  'lhc-collision': { install: lhcCollision, version: lhcCollisionVersion },
  'packet-stream': { install: packetStream, version: packetStreamVersion },
  'site-threads': { install: siteThreads, version: siteThreadsVersion },
  spark: { install: spark, version: sparkVersion },
  piles: { install: piles, version: pilesVersion },
}

// The scene cores (`kind: "core"` in their visual.json): the talks' framework-free 3D explainers, each a
// module with create<Name>Scene(canvas, container, opts) → { setPaused, restart, dispose }. They are not
// stage builders: nothing here imports them or registers them with the stage, so a deck that does not use one
// carries none. A slide mounts one with <VisualCore id="pet-ring" fallback="…" /> (components/VisualCore.vue; its
// lib/core/registry.js loads the module lazily by the entry named here), or a talk imports it by its path, e.g.
//   import { createPetScene } from 'slidev-addon-visuals/pet-ring'
// and mounts it in its own wrapper (the talk's <PetScene>). Their sounds come from 'slidev-addon-visuals/kit/sound'.
export const CORES = {
  'bragg-peak': { version: '1.1.0', entry: 'createBraggScene', module: 'slidev-addon-visuals/bragg-peak' },
  'cloud-chamber': { version: '1.1.0', entry: 'createCloudChamberScene', module: 'slidev-addon-visuals/cloud-chamber' },
  dipole: { version: '1.1.0', entry: 'createDipoleScene', module: 'slidev-addon-visuals/dipole' },
  'magnetic-tracks': { version: '1.1.0', entry: 'createMagneticTracksScene', module: 'slidev-addon-visuals/magnetic-tracks' },
  'pet-ring': { version: '1.0.0', entry: 'createPetScene', module: 'slidev-addon-visuals/pet-ring' },
  'spectral-xray': { version: '1.1.0', entry: 'createSpectralXrayScene', module: 'slidev-addon-visuals/spectral-xray' },
  timepix: { version: '1.1.0', entry: 'createTimepixScene', module: 'slidev-addon-visuals/timepix' },
  touch: { version: '1.1.0', entry: 'createTouchScene', module: 'slidev-addon-visuals/touch' },
  trigger: { version: '1.1.0', entry: 'createTriggerScene', module: 'slidev-addon-visuals/trigger' },
  web: { version: '1.1.0', entry: 'createWebScene', module: 'slidev-addon-visuals/web' },
}

// installVisuals(registerBuilder, { only?: [id], options?: { [id]: {…} } })
export function installVisuals(registerBuilder, { only, options = {} } = {}) {
  for (const [id, v] of Object.entries(VISUALS)) if (!only || only.includes(id)) v.install(registerBuilder, options[id])
}
