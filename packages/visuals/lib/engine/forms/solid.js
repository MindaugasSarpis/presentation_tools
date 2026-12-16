// solid: a Scienced draft part (shape box | sphere | cylinder | cone | torus | capsule | tube | arrow | group, a
// palette swatch, a finish). It has no grains: Scienced's own compiler builds it from the draft the Scienced
// target writes (../targets/scienced.mjs). A spec with a solid part targets Scienced only (the schema), so the stage
// never draws one; here it is an empty set, so the lock and the budget count nothing for it and a shared stream
// is not moved by it.
import { grainSet } from '../grainset.js'

export default function solid() { return grainSet(0) }
