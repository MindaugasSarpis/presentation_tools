// The frame-rate guard's rule (space.js steps the pixel ratio down, then halves the dust, when it says so).
// Pure, so node holds it to account (test/watchdog.test.mjs).
//
//   const guard = createFrameGuard()
//   each rendered frame: guard.feed(wallSeconds, maxFps) → true when a window ended slow (step down now)
//   guard.reset()   a new window (the frame cap changed: what it measured was another rate)
//
// Wall time, not the world's: the world's time is clamped at 12 fps, so at 3 fps (llvmpipe at 1920 × 1080) a window
// of it took four times as long and the plate came after half a minute (Task 8). A window is 2 s of wall time, after
// 4 s of warm-up; a frame past a second is a gap (a hidden tab, a resume) and not counted. The window is judged by
// its MEDIAN frame time, not its mean: a few long frames (a first visit's shader compile, an upload, a decoder
// starting) do not step a fast machine down, and a step never steps back. Under a frame cap the cap's own rate is
// not slowness (modes.js guardSlow).
import { guardSlow } from './modes.js';

export const GUARD = { startS: 4, windowS: 2, gapS: 1 };

const median = (xs) => { const a = xs.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

export function createFrameGuard(opts = {}) {
  const o = { ...GUARD, ...opts };
  let up = 0, time = 0, frames = [];
  return {
    feed(dtS, maxFps = null) {
      if (!(dtS > 0) || dtS > o.gapS) return false;
      up += dtS;
      if (up <= o.startS) return false;
      frames.push(dtS); time += dtS;
      if (time < o.windowS) return false;
      const m = median(frames);
      frames = []; time = 0;
      return guardSlow(1 / m, maxFps);
    },
    reset() { frames = []; time = 0; },   // the warm-up is once per world
  };
}
