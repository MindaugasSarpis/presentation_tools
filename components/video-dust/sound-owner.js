// One window owns the clips' sound (LPPM, 21 Dec 2026). With the presenter's window and the audience's open on one
// machine, both played each clip with sound: the room heard it twice, and the presenter's copy covered for an audience
// window that had had no press (there the clips were paused on their sound and the music refused, and the room heard the
// presenter's clips and no music). The stage's audience window reports its sound over the BroadcastChannel
// `slidev-stage:sound` every 2 s (slidev-addon-stage, stage/sound-status.js), with `armed`: whether it has had a press.
// While a report younger than STALE_MS says armed, the presenter's window plays its clips muted. With none (a deck
// without the stage, no audience window open, a browser that does not say, an audience window with no press yet) the
// presenter's window plays them with sound, as before.
export const SOUND_CHANNEL = 'slidev-stage:sound'
export const STALE_MS = 5000
export const CHECK_MS = 1000

// whether the audience's window has the sound (pure): an armed report, fresh
export const audienceOwns = (report, now = Date.now()) => !!report && report.armed === true && now - (report.at || 0) <= STALE_MS

// watchAudience({ win, onChange, now }) → { owns(), stop() }: onChange(owns) on each change, a report or a report gone
// stale (looked at every CHECK_MS)
export function watchAudience({ win = globalThis, onChange = () => {}, now = () => Date.now() } = {}) {
  let report = null, owns = false, ch = null
  const check = () => { const o = audienceOwns(report, now()); if (o !== owns) { owns = o; try { onChange(o) } catch { /* the caller's */ } } }
  try {
    ch = new win.BroadcastChannel(SOUND_CHANNEL)
    ch.onmessage = (m) => { const d = m?.data; if (d?.type === 'report' && d.report) { report = d.report; check() } }
    ch.postMessage({ type: 'ask' })   // the audience's window answers with its report
  } catch { /* no BroadcastChannel: no audience is heard, the presenter's clips keep their sound */ }
  const timer = setInterval(check, CHECK_MS)
  return {
    owns: () => audienceOwns(report, now()),
    stop() { clearInterval(timer); try { ch?.close() } catch { /* closed */ } },
  }
}
