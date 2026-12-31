// slidev-addon-visuals/lhcb-event: one real LHCb collision as data, and the paths its particles take.
//
//   import { EVENT, trajectories } from 'slidev-addon-visuals/lhcb-event'
//   import { setLhcbTracks } from 'slidev-addon-stage/plugins/lhcb'
//   setLhcbTracks(trajectories(EVENT).tracks.map((t) => t.pts))     // the stage's detector lights the grains they pass
//
//   EVENT        the default event: an anti-Λb⁰ → J/ψ p̄ K⁺ candidate, CERN Open Data record 28040 (LHCb 2012, 8 TeV,
//                DIMUON stream; CC0 as the file states), run 124143, event 39463039: 65 good tracks from one vertex
//   CANDIDATE    that candidate's own record: the track indices of its two muons, antiproton and kaon, its vertex,
//                masses and selection (lhc-collision/input/lhcb-record-28040.candidate.json)
//   loadEvent(name) → Promise<event>: 'lb' (EVENT), 'dijet' (record 24506, a dijet event of 237 good tracks from two
//                vertices: the talks' opening) or 'cms' (CMS record 300, a Higgs → 4 leptons candidate, in CMS's own
//                format: trajectories does not read it. The package exports no reader for it; the `lhc-collision`
//                builder draws it, `event: cms`). The two that are not the default load as chunks of their own.
//   EVENTS       the names loadEvent takes
//   trajectories, readEvent, kick, MAG: lib/lhcb-event.js
// The records, licences and sha256 of the files: lhc-collision/visual.json `inputs`.
import EVENT from './lhc-collision/input/lhcb-record-28040.json'
import CANDIDATE from './lhc-collision/input/lhcb-record-28040.candidate.json'

export { trajectories, readEvent, kick, MAG } from './lib/lhcb-event.js'
export { EVENT, CANDIDATE }

const LOADERS = {
  lb: () => Promise.resolve(EVENT),
  dijet: () => import('./lhc-collision/input/lhcb-record-24506.json').then((m) => m.default ?? m),
  cms: () => import('./lhc-collision/input/cms-record-300.json').then((m) => m.default ?? m),
}
export const EVENTS = Object.keys(LOADERS)
export function loadEvent(name = 'lb') {
  const load = LOADERS[name]
  if (!load) return Promise.reject(new Error(`lhcb-event: no event '${name}' (${EVENTS.join(', ')})`))
  return load()
}
