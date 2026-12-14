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
import { install as lhcFccRings, VERSION as lhcFccRingsVersion } from './lhc-fcc-rings/builder.js'
import { install as pentaquarkChannels, VERSION as pentaquarkChannelsVersion } from './pentaquark-channels/builder.js'

export const VISUALS = {
  'lis-module': { install: lisModule, version: lisModuleVersion },
  globe: { install: globe, version: globeVersion },
  'lhcb-shaded': { install: lhcbShaded, version: lhcbShadedVersion },
  pentaquark: { install: pentaquark, version: pentaquarkVersion },
  'pentaquark-interiors': { install: pentaquarkInteriors, version: pentaquarkInteriorsVersion },
  'lhc-fcc-rings': { install: lhcFccRings, version: lhcFccRingsVersion },
  'pentaquark-channels': { install: pentaquarkChannels, version: pentaquarkChannelsVersion },
}

// installVisuals(registerBuilder, { only?: [id], options?: { [id]: {…} } })
export function installVisuals(registerBuilder, { only, options = {} } = {}) {
  for (const [id, v] of Object.entries(VISUALS)) if (!only || only.includes(id)) v.install(registerBuilder, options[id])
}
