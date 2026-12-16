// A slide as its recording. Innoday's close (Oct 2026) was a recorded clip with
// the music slaved to it, and it played whole; Užsikrauk karjerai's close, live
// on a laptop, went white and missed its accent. `space.recorded` lets any slide
// be what the recorder filmed, over a world that could run it:
//
//   space:
//     recorded: plate        # the slide's plate (slidev-stage-record --plate: NN-plate.mp4)
//     recorded: clip         # the slide's own clip is the picture (the world rests under it)
//     recorded: { kind: plate, music: starfire_finale, at: 13.5 }
//                            # …and the video keeps the music's time: its 0 s is the
//                            # playing <StageSoundtrack> track's `at` s (music: a part of its path)
//
// The world rests under it, so the machine's GPU is the decoder's. A slide whose
// plate no URL answers for (never recorded, or plates off) runs the world as live.
// Pure, so node can hold it to account (test/recorded.test.mjs).

import { plateEntry } from './fallback.js';
import { modeLayer } from './modes.js';

const KINDS = ['plate', 'clip'];

// a slide's `space` → { kind, sync: { track, at } | null }, or null when it is live
export function recordedOf(space) {
  const r = space && typeof space === 'object' ? space.recorded : null;
  if (typeof r === 'string') return KINDS.includes(r) ? { kind: r, sync: null } : null;
  if (!r || typeof r !== 'object') return null;
  const kind = KINDS.includes(r.kind) ? r.kind : 'plate';
  const at = Number.isFinite(Number(r.at)) ? Number(r.at) : 0;
  return { kind, sync: typeof r.music === 'string' && r.music ? { track: r.music, at } : null };
}

// The element a music-synced recorded slide (`recorded: { music }`) keeps on the music: a plate slide's current
// plate, the <video> StagePlate marks data-current (the plate of the deck's click, plateFor: the highest click at or
// below it with a plate, else the slide's own; rc.9: the slide's first plate was taken, and a slide with click plates
// kept the wrong one on the music), none while none is current; a clip slide's clip. `plates`: the stage's root.
export function syncedVideo(r, no, { plates = null, doc = globalThis.document } = {}) {
  if (!r) return null;
  if (r.kind === 'plate') return plates?.querySelector?.(`.plate video[data-slide="${no}"][data-current]`) || null;
  return doc?.querySelector?.(`.slidev-page-${no} .video-player video`) || null;
}

// The music second a synced video's 0 s stands at (review S1). The slide's clip and the slide's own plate: `at`, the
// music's second at the slide's start (recordedOf). A click's plate (data-click above 0, StagePlate's mark) began on
// its click: the music's second less the plate's own time when it is first seen playing (the click's second, however
// late that look came), kept while it stays the one steered; until it plays, none (it is not steered). Called on every
// look, so a click back and forward again takes a new origin. → { el, at }
export function syncOrigin(prev, v, m, at) {
  const k = Number(v?.dataset?.click || 0);
  if (!v || !k) return { el: v || null, at };
  if (prev && prev.el === v && prev.at != null) return prev;
  if (v.paused || m == null) return { el: v, at: null };
  return { el: v, at: m - (v.currentTime || 0) };
}

// What stands under the slide. base: the stage's own layer (stage/fallback.js); over a
// running world (`world`), the slide's plate when the slide is recorded or the watchdog
// handed it over (slowSlide), unless its plate is missing or plates are off. A fallback
// layer stands; a fallback plate that is missing is the living still, as before. With no
// slide-level reason, the mode says (stage/modes.js modeLayer: live the world, recorded the
// plate or the world at its floor, light the plate or the living still, print the still).
export function layerNow({ base, slide, recorded = null, slowSlide = null, plateMissing = new Set(), plates = true, mode = 'live' }) {
  const missing = plateMissing.has(slide);
  if (base === 'plate') return missing ? 'living' : 'plate';
  if (base !== 'world' && base !== 'world-floor') return base;
  const hasPlate = plates !== false && !missing;
  const wants = recorded?.kind === 'plate' || (slowSlide != null && slowSlide === slide);
  if (wants && hasPlate) return 'plate';
  return modeLayer({ mode, base, hasPlate });
}

// Where a recorded slide's plate starts over a running world, by how the deck got there
// (plateEntry, as the fallback's plates): from its top on a forward step from the slide before
// (and at the deck's opening), else held at its end (HOLD: StagePlate seeks there) — a back-step
// or a jump shows the settled slide, not an arrival the audience saw the other way.
export const HOLD = 1e9;
export const plateStart = (from, to) => (plateEntry(from, to) === 'replay' ? 0 : HOLD);

// The rate for a video that keeps the music's time: videoT its time, musicT the
// music's, at the music's second at the video's 0 s. Behind, it hurries; ahead, it
// slows, at most ±max; more than seekOver off (a jump, a late start) it is set
// where it belongs, at 0 at the earliest. Innoday's drop: gain 1.5, ±10 %.
export function slaveRate(videoT, musicT, at, { gain = 1.5, max = 0.1, seekOver = 1 } = {}) {
  const want = musicT - at, err = videoT - want;
  if (Math.abs(err) > seekOver) return { rate: 1, seek: Math.max(0, want) };
  return { rate: Math.min(1 + max, Math.max(1 - max, 1 - err * gain)), seek: null };
}
