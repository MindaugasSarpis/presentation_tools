// What <AtClipEnd> waits on: the slide's clip within `lead` seconds of its end. Pure, so node can hold it to account
// (test/visuals.test.mjs, with a fake media element).
//   atClipEnd(media, lead)            → true once the clip has ended, or is within `lead` s of its end
//   watchClipEnd(el, { lead, show })  → off(): show() the first time a clip under `el` (the slide's page, or the
//                                       <video> itself) reaches its end, from the media's own events, or fails (rc.10
//                                       review: a clip that errors shows what waits on it, as its end would)
// Media events do not bubble, but they are captured on the way down: one listener on the slide's page hears the
// <video> the player mounts there, whenever it mounts it, with no timer and no search for the element.
export const CLIP_EVENTS = ['timeupdate', 'durationchange', 'seeked', 'ended', 'error']

export function atClipEnd(media, lead = 0) {
  if (!media) return false
  if (media.ended) return true
  const d = media.duration
  return Number.isFinite(d) && d > 0 && media.currentTime >= d - lead
}

export function watchClipEnd(el, { lead = () => 0, show }) {
  if (!el?.addEventListener) return () => {}
  let done = false
  const leadOf = typeof lead === 'function' ? lead : () => lead
  const check = (e) => {
    // a <source>'s error is its media element's
    const m = e?.target?.tagName === 'SOURCE' ? e.target.parentElement : e?.target
    if (done || !m || !('currentTime' in m)) return   // a media element's event, not another's
    if (e.type === 'error' || atClipEnd(m, leadOf())) { done = true; show() }
  }
  for (const t of CLIP_EVENTS) el.addEventListener(t, check, true)
  return () => { for (const t of CLIP_EVENTS) el.removeEventListener(t, check, true) }
}
