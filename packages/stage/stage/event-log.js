// The stage's event log (rc.10): named moments of the world, each at the world time it happens, for whoever has to
// place something on them (a shot's camera and sound, `visuals render`; the recorder's --events). From the LPPM finale
// study (docs/visual-engine/finale/finale-study.md §3.8 on feat/shot-render): its crossing was found by a step in the
// frames' mean luma, which lags by up to five frames in slow motion; the engine's own time was never logged.
//
//   emitEvent(name, detail?, { world }?) → the entry: { name, world, slide, click, detail }
//     world   the world clock's t (the time the builders' update(t) and their shaders get, `__stage.state().elapsed`):
//             `world` when given (an event a builder has worked out to the instant, as the detector's front), else the
//             clock as it stands (the frame's t)
//     slide, click   where the deck was (the stage's slide and click when it emitted; null before the stage booted)
//     detail  the emitter's own (JSON-able), or null
//   The entry goes into the page's log and is dispatched as `slidev-stage:event` (event.detail: the entry).
//   stageEvents() → the log, oldest first (window.__stage.events()); cleared when the world is built again (a rebuild
//   starts the world's clock at 0). At most MAX_EVENTS, the oldest dropped.
import { shared } from './shared.js';
import { worldTime } from './steps.js';

export const EVENT = 'slidev-stage:event';
export const MAX_EVENTS = 10000;
const log = shared('event-log', () => ({ events: [], where: null }));

export function emitEvent(name, detail = null, { world } = {}) {
  const at = log.where ? log.where() : null;
  const e = {
    name: String(name),
    world: Number.isFinite(world) ? world : worldTime(),
    slide: at?.slide ?? null,
    click: at?.click ?? null,
    detail: detail ?? null,
  };
  log.events.push(e);
  if (log.events.length > MAX_EVENTS) log.events.splice(0, log.events.length - MAX_EVENTS);
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    try { window.dispatchEvent(new CustomEvent(EVENT, { detail: e })); } catch { /* a listener's throw is its own */ }
  }
  return e;
}
export const stageEvents = () => log.events.slice();
export function clearEvents() { log.events.length = 0; }
// Stage.vue: where the deck is, read at each event → { slide, click }
export function setEventWhere(fn) { log.where = typeof fn === 'function' ? fn : null; }
