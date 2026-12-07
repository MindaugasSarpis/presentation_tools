// The clip being watched loads first (rc.8). On the web its buffer is what keeps it playing: the
// next slides' clips and the soundtrack's later tracks wait until the current clip has AHEAD_S
// seconds buffered past its playhead (or all that is left of it), or the browser has stopped
// fetching it of its own accord. Before rc.8 they waited only for its first frame (`loadeddata`),
// and on a 12–20 Mbit/s line MasterTalk's 4-min zoom (≈8 Mbit/s) stalled four times in its first
// 20 s under ≈31 MB of music, the next clip and data loading beside it (7 Dec 2026); with them
// held back it played through.
//
// While the current slide's clips are short of that, VideoPlayer sets html[data-video-buffering];
// the stage's soundtrack reads it (packages/stage/stage/soundtrack.js, clipsBuffering()).
export const AHEAD_S = 12;
export const BUFFERING_ATTR = 'videoBuffering';   // html[data-video-buffering]

// a TimeRanges as [[start, end], …]
export function toRanges(tr) {
  const out = [];
  if (!tr) return out;
  for (let i = 0; i < tr.length; i++) out.push([tr.start(i), tr.end(i)]);
  return out;
}

// seconds buffered from t on (the range holding t; a hair's slack before its start)
export function bufferedAhead(ranges, t) {
  for (const [s, e] of ranges) if (t >= s - 0.25 && t <= e) return Math.max(0, e - t);
  return 0;
}

// whether the clip has its buffer: readyState ≥ HAVE_CURRENT_DATA, and AHEAD_S seconds ahead (or to
// its end), or the browser suspended its fetch with HAVE_FUTURE_DATA (it chose to stop: enough)
export function hasBuffer({ ranges = [], currentTime = 0, duration = NaN, readyState = 0, suspended = false }, ahead = AHEAD_S) {
  if (!(readyState >= 2)) return false;
  if (suspended && readyState >= 3) return true;
  const left = Number.isFinite(duration) ? Math.max(0, duration - currentTime - 0.1) : Infinity;
  return bufferedAhead(ranges, currentTime) >= Math.min(ahead, left);
}

// the same, read off a <video>. A `suspend` counts while the element is still idle (NETWORK_IDLE), and only once it has
// stayed so SUSPEND_HOLD_MS with no data since (VideoPlayer: a `progress` takes it back): Chromium fires one as it
// drops its first request to read a WebM's cues at the file's end, and loads again a moment later, LOADING by the
// time the event is read on one machine, still IDLE on another (rc.8 review, the venue suite's
// clip-flag-cleared-at-the-cap: the clip counted as settled with 4 s of its 40 s and its fetch held; CI run
// 47844322993 read it IDLE).
export const NETWORK_IDLE = 1;
export const SUSPEND_HOLD_MS = 1000;
export const videoHasBuffer = (v, suspended = false, ahead = AHEAD_S) => !!v && hasBuffer({
  ranges: toRanges(v.buffered), currentTime: v.currentTime, duration: v.duration, readyState: v.readyState,
  suspended: suspended && v.networkState === NETWORK_IDLE,
}, ahead);

// (rc.8 review) A clip that cannot get its buffer must not hold the others back for the rest of its
// slide. A network or decode error after `loadeddata` leaves networkState IDLE (not NO_SOURCE), so
// the fallback chain lets it be and its status stays 'ready'; its buffer never grows and no
// `suspend` comes. So the clip counts as settled when it has its buffer, has failed (the chain
// spent: status 'error'), broke off after its first frame (`error` with a MediaError, or `abort`),
// or SETTLE_CAP_MS have passed since its slide became the current one (a fetch that stalls for
// good: no event says so, `stalled` repeats every few seconds while it waits).
export const SETTLE_CAP_MS = 20000;
export const clipSettled = ({ status, buffered = false, broke = false, capped = false }) =>
  status === 'error' || broke || capped || (status === 'ready' && buffered);
// every clip on page n settled (clips, loaded: page → how many players stand / have settled there)
export function pageSettled(clips, loaded, n) {
  const c = clips.get(n) || 0;
  return c === 0 || (loaded.get(n) || 0) >= c;
}
