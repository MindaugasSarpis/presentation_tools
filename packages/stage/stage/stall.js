// The stall guard: a world that is expected to draw and does not. From Užsikrauk
// karjerai's slide 16 (26 Oct 2026, MacBook M2): the GPU process failed, no
// `webglcontextlost` fired, the page went white, and the watchdog (stage/watchdog.js),
// which reads frame times, had no frames to read. Two signs, both read from a timer
// (a setInterval in components/Stage.vue, never from rAF, which is what has stopped):
//
//   no frame for over `gapMs` while the tab is visible and the world is running
//   the frame read back blank (all samples transparent or all white; space.readBlank)
//
// Either way the stage does what it does for `slow`: the slide to its plate, the world
// built again a tier lower behind it, at the last tier the `stall` fallback.
//
//   const g = createStallGuard();  g.reset(nowMs)
//   every everyMs: g.tick(nowMs, { lastFrameMs, visible, paused }) → 'ok' | 'stall'
//
// `paused`: the world is not expected to draw (a clip covers it, a recorded rest, a
// fallback, the recorder, print). Any tick that is hidden or paused restarts the clock, so
// neither the first tick after it nor a wake from sleep counts a gap that was not one. So does a
// late tick (over twice `everyMs` since the last): the failure this guards is rAF dead while
// timers still run on time; a late timer means the main thread was blocked (a shader compile, a
// texture upload, a sleep with the tab still visible), and the overdue tick would read the frame
// it blocked as a stall.
//
// A world that boots (reset) or resumes (the first tick after a hidden or paused one) gets the
// watchdog's grace (`graceMs`, WATCHDOG.graceS): one GPU-side hiccup right after it (shaders,
// an HDMI connected and the display reconfigured) is not a stall and does not cost a tier.
import { WATCHDOG } from './watchdog.js';

export const STALL = { gapMs: 1000, everyMs: 500, blankEveryS: 2, graceMs: WATCHDOG.graceS * 1000 };

export function createStallGuard(opts = {}) {
  const o = { ...STALL, ...opts };
  let start = 0, lastTick = null;
  return {
    tick(nowMs, { lastFrameMs = 0, visible = true, paused = false } = {}) {
      const late = lastTick != null && nowMs - lastTick > 2 * o.everyMs;
      lastTick = nowMs;
      if (!visible || paused) { start = nowMs + o.graceMs; return 'ok'; }   // resumed: a grace from here
      if (late) { start = Math.max(start, nowMs); return 'ok'; }            // a grace under way is not cut short
      return nowMs - Math.max(start, lastFrameMs) > o.gapMs ? 'stall' : 'ok';
    },
    reset(nowMs, { grace = o.graceMs } = {}) { start = nowMs + grace; lastTick = nowMs; },
    // still in the grace after a boot or a resume
    inGrace(nowMs) { return nowMs < start; },
  };
}

// pixels: RGBA samples (4 bytes each) read from the drawing buffer. Blank is all
// transparent or all exactly white, while the world is expected to draw; a dark frame
// is a frame. No samples is no verdict.
export function isBlank(pixels, expectDrawn) {
  if (!expectDrawn || !pixels || pixels.length < 4) return false;
  let clear = true, white = true;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] !== 0) clear = false;
    if (pixels[i] !== 255 || pixels[i + 1] !== 255 || pixels[i + 2] !== 255) white = false;
  }
  return clear || white;
}
