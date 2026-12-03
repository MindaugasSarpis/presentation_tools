// The frame-rate guard's rule (space.js steps the pixel ratio down, then halves the dust, when it says so).
// Pure, so node holds it to account (test/watchdog.test.mjs).
//
//   const guard = createFrameGuard()
//   each rendered frame: guard.feed(wallSeconds, maxFps) → true when a window ended slow (step down now)
//   guard.reset()   a new window (the frame cap changed: what it measured was another rate)
//
// Wall time, not the world's: the world's time is clamped at 12 fps, so at 3 fps (llvmpipe at 1920 × 1080) a window
// of it took four times as long and the plate came after half a minute (Task 8). A window is 2 s of wall time, after
// 4 s of warm-up; a frame past a second is a gap (a hidden tab, a resume) and not counted.
// A window is slow when its slow frames fill at least half of its wall time: time-weighted, so a few long frames on
// a fast machine (a first visit's shader compile, an upload, a decoder starting: one 900 ms frame is 45 % of a window
// at most) do not step it down for good, and a machine whose frames are mostly fast but whose slow ones take most of
// the time (two of 16 ms to one of 120 ms: 79 %) does step. A slow frame is one longer than the 40 fps line, or under
// a frame cap 80 % of the cap's rate where that is lower (modes.js guardSlow): a capped frame is never slow.
export const GUARD = { startS: 4, windowS: 2, gapS: 1, share: 0.5 };

// the slow-frame threshold in seconds: 1 / min(40, 0.8 × cap) — 25 ms uncapped, 41.7 ms under a 30 fps cap
export const slowFrameS = (maxFps) => 1 / (Number.isFinite(maxFps) && maxFps > 0 ? Math.min(40, 0.8 * maxFps) : 40);

export function createFrameGuard(opts = {}) {
  const o = { ...GUARD, ...opts };
  let up = 0, time = 0, slow = 0;
  return {
    feed(dtS, maxFps = null) {
      if (!(dtS > 0) || dtS > o.gapS) return false;
      up += dtS;
      if (up <= o.startS) return false;
      time += dtS;
      if (dtS > slowFrameS(maxFps)) slow += dtS;
      if (time < o.windowS) return false;
      const out = slow >= o.share * time;
      time = 0; slow = 0;
      return out;
    },
    reset() { time = 0; slow = 0; },   // the warm-up is once per world
  };
}
