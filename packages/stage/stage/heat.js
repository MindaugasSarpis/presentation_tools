// The heat meter: a laptop that slows over minutes, not seconds. From Užsikrauk karjerai (26 Oct
// 2026): the MacBook overheated during a short talk, the sound went choppy, then the slide went
// white. The watchdog (stage/watchdog.js) reads a 2 s window and catches a machine that is slow
// now; this reads the trend, so the stage can step down before it fails (components/Stage.vue).
//
//   const heat = createHeatMeter()
//   each frame: heat.feed(frameMs, wallSeconds) → 'ok' | 'hot'   (hot once, until reset)
//   heat.reset(wallSeconds)       a new baseline (after the world is rebuilt)
//   heat.state() → { baselineMs, nowMs }     for the ?stage-debug panel
//   heat.size()  → live buckets (bounded)
//
// Baseline: the median frame time over the first `baselineS` of running world after the first frame
// or a reset. Hot: the median of the last `windowS` is at least `ratio` × baseline and at least
// `floorMs`. A frame longer than `gapMs` is a gap (a hidden tab, a clip covering the world) and is
// not counted; a baseline or window with under `minFrames` frames says nothing.
//
// Memory: per-second histograms of frame time (0.5 ms bins up to 200 ms; slower frames in the last
// bin), a ring of at most windowS + 1 of them and a running total, so the meter's size is fixed
// whatever the length of the talk (90 minutes of 60 fps is 324 000 frames, none kept).
export const HEAT = { baselineS: 120, windowS: 60, ratio: 1.6, floorMs: 20, gapMs: 1000 };
const BIN = 0.5, BINS = 401, MIN_FRAMES = 60;

const median = (h, n) => {
  let seen = 0;
  for (let i = 0; i < BINS; i++) { seen += h[i]; if (seen * 2 >= n) return i * BIN; }
  return (BINS - 1) * BIN;
};

export function createHeatMeter(opts = {}) {
  const o = { ...HEAT, ...opts };
  let t0 = null, said = false, baseline = null, nowMs = null;
  let base, baseN, total, totalN, ring, evalAt;
  const fresh = () => { base = new Uint32Array(BINS); baseN = 0; total = new Uint32Array(BINS); totalN = 0; ring = []; evalAt = -1; };
  fresh();
  const drop = (b) => { for (let i = 0; i < BINS; i++) total[i] -= b.h[i]; totalN -= b.n; };
  return {
    feed(ms, now) {
      if (t0 == null) t0 = now;
      if (!(ms > 0) || ms > o.gapMs) return 'ok';
      const bin = Math.min(BINS - 1, Math.round(ms / BIN));
      if (baseline == null) {
        if (now - t0 < o.baselineS) { base[bin]++; baseN++; return 'ok'; }
        if (baseN < MIN_FRAMES) { base = new Uint32Array(BINS); baseN = 0; t0 = now; return 'ok'; }   // too sparse (a world that mostly rests): start again
        baseline = median(base, baseN);
        t0 = now;
      }
      const sec = Math.floor(now);
      let b = ring[ring.length - 1];
      if (!b || b.s !== sec) { b = { s: sec, h: new Uint16Array(BINS), n: 0 }; ring.push(b); }
      b.h[bin]++; b.n++; total[bin]++; totalN++;
      while (ring.length && ring[0].s <= sec - o.windowS) drop(ring.shift());
      if (now - t0 < o.windowS || evalAt === sec || totalN < MIN_FRAMES) return 'ok';
      evalAt = sec;   // the median is read once a second (and kept current after `hot`, for the panel)
      nowMs = median(total, totalN);
      if (!said && nowMs >= o.ratio * baseline && nowMs >= o.floorMs) { said = true; return 'hot'; }
      return 'ok';
    },
    reset(now) { t0 = now == null ? null : now; said = false; baseline = null; nowMs = null; fresh(); },
    state() { return { baselineMs: baseline, nowMs }; },
    size() { return ring.length; },
  };
}
