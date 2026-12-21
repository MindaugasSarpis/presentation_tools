// Tap to play (rc.10, E11 of LPPM's harvest): a clip slide opened straight on an iPhone, with no gesture yet on the
// page, stays stopped. iOS refuses the player's play() (muted too, in Low Power Mode), and Chromium pauses a muted
// clip the moment its sound is turned on without a gesture. LPPM's notes, 8 Dec 2026: "a tap on it does not start it
// (no tap-to-play in the player)"; on the day, "tap the cover once before the aftermovie". Now a refused start arms one
// press on the page (a tap, a click or a key) that starts the clip, with its sound, inside that press, and is used up
// by it: it does not also go on to the next slide or click, so nothing advances without a press of its own.
//
//   armTapToPlay(start, { win }) → disarm(): `start()` runs inside the next press, once; the press is stopped there
//   (capture phase on the window: before Slidev's keys and anything on the page). A modifier chord and a key held down
//   (a repeat) are not a press for the clip. Disarmed when the slide goes or the player is let go.
//
// The press is the music's too (rc.10 review): a key stopped here never reaches the stage's music press (a listener on
// the window, bubbling), so the tap hands it on first (soundtrackState().pressNow, by its Symbol.for key: this file is
// the player's, the music the stage's). A pointerup's own pointerdown has reached it already. And a pointerup used
// here takes the click that follows it too (one, within 1 s): on the native ▶ that click would pause what just started.
//
// The press events are the ones a browser lets start sound within: `pointerup` (a touch's end; WebKit's tap, Chromium's
// activation for a touch) and `keydown`. A `pointerdown` is not one for a touch in Chromium.
export const TAP_EVENTS = ['pointerup', 'keydown'];

const musicPress = () => globalThis[Symbol.for('slidev-addon-stage/soundtrack')]?.pressNow;

export function armTapToPlay(start, { win = typeof window !== 'undefined' ? window : null } = {}) {
  if (!win?.addEventListener) return () => {};
  let done = false;
  const eatClick = () => {
    const until = Date.now() + 1000;
    const eat = (c) => { win.removeEventListener('click', eat, true); if (Date.now() > until) return; c.preventDefault?.(); c.stopImmediatePropagation?.(); c.stopPropagation?.(); };
    win.addEventListener('click', eat, true);
    setTimeout(() => win.removeEventListener('click', eat, true), 1000);
  };
  const off = () => { for (const t of TAP_EVENTS) win.removeEventListener(t, on, true); };
  function on(e) {
    if (done) return;
    if (e.type === 'keydown' && (e.repeat || e.metaKey || e.ctrlKey || e.altKey || ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key))) return;
    if (e.type === 'pointerup' && e.button > 0) return;
    done = true; off();
    if (e.type === 'keydown') { try { musicPress()?.(e); } catch { /* the music's */ } }
    e.preventDefault?.(); e.stopImmediatePropagation?.(); e.stopPropagation?.();
    if (e.type === 'pointerup') eatClick();
    start();
  }
  for (const t of TAP_EVENTS) win.addEventListener(t, on, true);
  return () => { done = true; off(); };
}
