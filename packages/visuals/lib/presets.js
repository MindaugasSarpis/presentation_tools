// A visual's camera presets for a deck's own code (<VisualAfterClip>): the manifests' `presets`, moved to
// where the deck put the visual's station (lib/pose.mjs).
import lisModule from '../lis-module/visual.json'
import globe from '../globe/visual.json'
import lhcbShaded from '../lhcb-shaded/visual.json'
import pentaquark from '../pentaquark/visual.json'
import pentaquarkInteriors from '../pentaquark-interiors/visual.json'
import lhcFccRings from '../lhc-fcc-rings/visual.json'
import pentaquarkChannels from '../pentaquark-channels/visual.json'
import augustasFlow from '../augustas-flow/visual.json'
import hexBoard from '../hex-board/visual.json'
import { poseOf, stationOrigin } from './pose.mjs'

const MANIFESTS = [lisModule, globe, lhcbShaded, pentaquark, pentaquarkInteriors, lhcFccRings, pentaquarkChannels, augustasFlow, hexBoard]

// presetPose('lhc-fcc-rings', 'after', [1000, 0, 0]) → { at, dist, yaw, pitch, path? } in the deck's world
export function presetPose(visual, preset, origin = [0, 0, 0]) {
  return poseOf(MANIFESTS.find((m) => m.id === visual)?.presets?.[preset], origin)
}

// originAt('lhc-fcc-rings', space.station('rings')) → [1000, 0, 0]: where the deck put the visual at that station
export function originAt(visual, station) {
  return stationOrigin(station, MANIFESTS.find((m) => m.id === visual)?.builders || [])
}
