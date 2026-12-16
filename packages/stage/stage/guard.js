// The frame-rate guard's rule (space.js steps the pixel ratio down, then halves the dust, when it says so, and back up
// when the frames have come back). Pure, so node holds it to account (test/watchdog.test.mjs).
//
//   const guard = createFrameGuard()
//   each rendered frame: guard.feed(wallSeconds, maxFps, level) → 'down' | 'up' | null
//                        (level: the guard's step now, 0 full … 2; a step down at 2 and a step up at 0 are never said)
//   guard.reset()   a new window (the frame cap changed, the world rested: what it measured was another rate)
//
// Wall time, not the world's: the world's time is clamped at 12 fps, so at 3 fps (llvmpipe at 1920 × 1080) a window
// of it took four times as long and the plate came after half a minute (Task 8). A window is 2 s of wall time, after
// 4 s of warm-up; a frame past a second is a gap (a hidden tab, a resume) and not counted.
// A window is slow when its slow frames fill at least half of its wall time: time-weighted, so a few long frames on
// a fast machine (a first visit's shader compile, an upload, a decoder starting: one 900 ms frame is 45 % of a window
// at most) do not step it down for good, and a machine whose frames are mostly fast but whose slow ones take most of
// the time (two of 16 ms to one of 120 ms: 79 %) does step. A slow frame is one longer than the 40 fps line, or under
// a frame cap 80 % of the cap's rate where that is lower (modes.js guardSlow): a capped frame is never slow.
//
// Recovery (LPPM, 16 Dec 2026: four looping videos over a black world held frames near 30 a second, the guard stepped
// to 0.5 within 5 s and the rest of the deck ran at half resolution): a window is good when slow frames fill under
// 10 % of it. Four good windows in a row (8 s) step up one, never sooner than 10 s after a step down. A good window at
// 0.5 does not prove 1.0 will hold: a step down before the step up has had its own four good windows blames the step
// up, and the next step up waits 30 s, then 120 s, then not at all. Failures decay, one per `decayS` without a blame,
// so three chance blames do not hold low resolution for the rest of a talk (the rc.9 review: a load that turned heavy
// 3.5 s after each step up came in the third window after it, outside a 6 s blame, and the guard flipped 0↔1 37 times
// in 300 s).
export const GUARD = {
  startS: 4, windowS: 2, gapS: 1, share: 0.5,   // a window is slow when slow frames fill half of it
  upShare: 0.1,                                  // a window is good when slow frames fill under 10 % of it
  upWindows: 4,                                  // good windows in a row before a step up (8 s)
  coolS: 10,                                     // no step up sooner than this after a step down
  backoffS: [30, 120, Infinity],                 // after a blamed step up the next waits this long (the third time: never…)
  decayS: 300,                                   // …until a failure decays: one per this long without a blame
};

// the slow-frame threshold in seconds: 1 / min(40, 0.8 × cap) — 25 ms uncapped, 41.7 ms under a 30 fps cap
export const slowFrameS = (maxFps) => 1 / (Number.isFinite(maxFps) && maxFps > 0 ? Math.min(40, 0.8 * maxFps) : 40);

export function createFrameGuard(opts = {}) {
  const o = { ...GUARD, ...opts };
  let up = 0, time = 0, slow = 0, good = 0, sinceDown = Infinity, probing = false, fails = 0, wait = 0, calm = 0;
  return {
    feed(dtS, maxFps = null, level = 0) {
      if (!(dtS > 0) || dtS > o.gapS) return null;
      up += dtS;
      if (up <= o.startS) return null;
      time += dtS; sinceDown += dtS;
      if (fails > 0 && (calm += dtS) >= o.decayS) { fails--; calm = 0; wait = fails ? o.backoffS[Math.min(fails, o.backoffS.length) - 1] : 0; }
      if (dtS > slowFrameS(maxFps)) slow += dtS;
      if (time < o.windowS) return null;
      const share = slow / time;
      time = 0; slow = 0;
      if (share >= o.share) {
        good = 0;
        if (level >= 2) return null;
        // the step up has not proved itself (its four good windows): it is blamed, once
        if (probing) { wait = o.backoffS[Math.min(fails, o.backoffS.length - 1)]; fails++; calm = 0; probing = false; }
        sinceDown = 0;
        return 'down';
      }
      good = share < o.upShare ? good + 1 : 0;
      if (probing && good >= o.upWindows) probing = false;   // the step up held
      if (level > 0 && good >= o.upWindows && sinceDown >= Math.max(o.coolS, wait)) {
        good = 0; probing = true;
        return 'up';
      }
      return null;
    },
    reset() { time = 0; slow = 0; good = 0; },   // the warm-up is once per world, the back-off too
  };
}
