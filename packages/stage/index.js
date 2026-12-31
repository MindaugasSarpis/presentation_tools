// slidev-addon-stage — what a deck can import.
//
//   // setup/main.ts in the deck
//   import { defineAppSetup } from '@slidev/types'
//   import { registerBuilder, definePalette, usePlugin } from 'slidev-addon-stage'
//
//   export default defineAppSetup(() => {
//     definePalette('venue', { accent: '#ff5c8a', dust: '#b03060' })
//     registerBuilder('beacon', (o, ctx) => { … return { group } }, { fields: ['pos'] })
//   })
//
// Everything registered before the Stage component boots is available to the
// deck's space.json.

import { registerBuilder, hasBuilder, builderTypes, builderFields, builderOf, buildStation, buildConstellation, helpers } from './stage/builders.js';
import { buildGalaxy, buildCollider } from './stage/forms.js';
import { setLabelSegmenter, setLabelFont, makeLabel, makeText } from './stage/labels.js';
import { orb, marble, shell, ball, setOrb } from './stage/materials.js';
import { PALETTES, DEFAULT_PALETTE, LOOKS, definePalette, resolvePalette, resolveLook, liftGround, paletteVars } from './stage/palette.js';
import { createSpace } from './stage/space.js';
import { warmAudio, playCollision, playWhoosh, playRise, startHum, stopHum, humProbe, stageOut, effectsContext, stageAudio, followOutput, watchOutputs } from './stage/sound.js';
import { shared } from './stage/shared.js';
import { formatCount, countLang } from './stage/count.js';
import { setStep, setSteps, stepOf, hasStep, onStep, setStepLater, setStepAt, tickSteps, stepWaiting, stepper, worldTime } from './stage/steps.js';
import { emitEvent, stageEvents, EVENT as STAGE_EVENT } from './stage/event-log.js';
import { seededRandom, withRandom } from './stage/random.js';
import { twinkleUniform, twinkleAt } from './stage/twinkle.js';
import { OFF, eventLatch } from './stage/events.js';
import { whenEntered } from './stage/slide-hooks.js';
import { createMusic, music, musicClock, musicVoiceAt, musicLatency, equalPower } from './stage/soundtrack.js';
import { soundLevel, onSoundLevel, musicKeys, installSoundKeys, stepLevel } from './stage/sound-level.js';
import { installMasterSound, masterKey, mediaVolume, outputText } from './stage/master-sound.js';
import { installSoundStatus, soundReport, statusText, followMedia, resink, refreshSoundStatus, STATUS_LABELS, STATUS_LABELS_LT } from './stage/sound-status.js';
import { recordedOf, layerNow, slaveRate } from './stage/recorded.js';
import { createWatchdog, WATCHDOG } from './stage/watchdog.js';
import { createFrameGuard, GUARD } from './stage/guard.js';
import { PICTURE_BLEND, LAYER_SAMPLES } from './stage/layers.js';
import { claimRest, restClaimed } from './stage/rest.js';
import { useStageLayer, NoWorld, noWorld, WORLD_LAYERS, NO_WORLD_LAYERS } from './stage/stage-layer.js';
import { GRAIN_BUDGET, grainsOf, litGrains, slideSteps } from './stage/budget.js';
import { GRAIN_GLSL, GRAIN_FRAG, NEAR, grainMaterial, grainPoints, grainGeometry } from './stage/grains.js';
import { setStageGate, whenGateOpen } from './stage/gate.js';
import { samplePixels, sampleFrame, decodeDepth, loadDepth, placeInDepth, makeDepthGrains, scaleLaw, poseOf, poseCamera, viewScale, POINT_GLSL } from './stage/depth-grains.js';
// the elements (spec 6.6): importing one registers its builder
import { TAKEOVER, isClip, placeAlongRays, buildTakeover, loadFrame } from './elements/takeover/index.js';

// Plugins shipped with the package, loaded on demand by name
// (`stage.plugins: [hadron]`), so a deck that does not want one never
// downloads it.
const SHIPPED = {
  hadron: () => import('./stage/plugins/hadron.js'),
  lhcb: () => import('./stage/plugins/lhcb.js'),
};
const installed = shared('plugins', () => new Set());   // one per page, whichever copy of the package installs
const api = { registerBuilder, setLabelSegmenter, setLabelFont, definePalette, helpers };

// usePlugin('hadron') | usePlugin({ name, install(api) }) → Promise<boolean>
export async function usePlugin(plugin) {
  let mod = plugin;
  if (typeof plugin === 'string') {
    if (installed.has(plugin)) return true;
    const load = SHIPPED[plugin];
    if (!load) { console.warn(`stage: no plugin named "${plugin}" (shipped: ${Object.keys(SHIPPED).join(', ')})`); return false; }
    mod = await load();
  }
  if (!mod || typeof mod.install !== 'function') { console.warn('stage: a plugin must export install(api)'); return false; }
  const key = mod.name || plugin;
  if (installed.has(key)) return true;
  mod.install(api);
  installed.add(key);
  return true;
}
export const shippedPlugins = () => Object.keys(SHIPPED);

export {
  createSpace,
  registerBuilder, hasBuilder, builderTypes, builderFields, builderOf, buildStation, buildConstellation, buildGalaxy, buildCollider, helpers,
  setLabelSegmenter, setLabelFont, makeLabel, makeText,
  orb, marble, shell, ball, setOrb,
  PALETTES, DEFAULT_PALETTE, LOOKS, definePalette, resolvePalette, resolveLook, liftGround, paletteVars,
  warmAudio, playCollision, playWhoosh, playRise, startHum, stopHum, humProbe, stageOut, effectsContext, stageAudio, followOutput, watchOutputs,
  formatCount, countLang,
  setStep, setSteps, stepOf, hasStep, onStep, setStepLater, setStepAt, tickSteps, stepWaiting, stepper, worldTime,
  emitEvent, stageEvents, STAGE_EVENT, seededRandom, withRandom,
  twinkleUniform, twinkleAt, OFF, eventLatch, whenEntered,
  createMusic, music, musicClock, musicVoiceAt, musicLatency, equalPower, soundLevel, onSoundLevel, musicKeys, installSoundKeys, stepLevel, installMasterSound, masterKey, mediaVolume, outputText, installSoundStatus, soundReport, statusText, followMedia, resink, refreshSoundStatus, STATUS_LABELS, STATUS_LABELS_LT,
  recordedOf, layerNow, slaveRate, createWatchdog, WATCHDOG, createFrameGuard, GUARD, PICTURE_BLEND, LAYER_SAMPLES, claimRest, restClaimed, GRAIN_BUDGET, grainsOf, litGrains, slideSteps,
  GRAIN_GLSL, GRAIN_FRAG, NEAR, grainMaterial, grainPoints, grainGeometry,
  setStageGate, whenGateOpen,
  useStageLayer, NoWorld, noWorld, WORLD_LAYERS, NO_WORLD_LAYERS,
  samplePixels, sampleFrame, decodeDepth, loadDepth, placeInDepth, makeDepthGrains, scaleLaw, poseOf, poseCamera, viewScale, POINT_GLSL,
  TAKEOVER, isClip, placeAlongRays, buildTakeover, loadFrame,
};
