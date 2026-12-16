// Clip controls on demand (owner, 3 Dec 2026: "call up video controls, in case I need to rewind, but only
// on demand"). The native bar shows only while the pointer is over a clip's bottom edge, which does not
// work from the presenter window or a clicker.
//
// - `V` shows the clip's native control bar, `V` again hides it (also on a slide change); `[` and `]`
//   seek 5 s back / forward and keep the play state (a paused clip stays paused); in the presenter's window `V` flips the
//   audience's bar, which says its state back for the presenter's own clip to follow;
// - the keys act on the current slide's clip: with two, the one that is playing, else the first; a slide
//   with no clip ignores them; arrows and space keep navigating, nothing here changes the slide;
// - the press is taken in the capture phase, ahead of a slide's own listener; a press in one window
//   reaches the others over a BroadcastChannel `slidev-stage:clip`;
// - the players (root components/VideoPlayer.vue) register themselves in a slot on `globalThis`:
//   `{ video(), active(), shown(), toggle(on), seek(t) }` (the slot name is CLIP_PLAYERS_SLOT; test/clip-keys.test.mjs
//   reads VideoPlayer.vue for the same name and shape). `V` allows no repeat, `[` and `]` do (scrubbing back);
// - a clip with `controls` off has no bar to show: `V` does nothing there (`[` and `]` still seek).
export const CLIP_STEP_S = 5;
const SLOT = Symbol.for('slidev-stage/clip-keys');
export const CLIP_PLAYERS_SLOT = 'slidev-stage/clip-players';
const PLAYERS = Symbol.for(CLIP_PLAYERS_SLOT);

export function clipKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return null;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return null;
  if (e.key === 'v' || e.key === 'V') return 'toggle';
  if (e.key === '[') return 'back';
  if (e.key === ']') return 'forward';
  return null;
}

// where a seek lands: inside the clip, a hair before its end (the end is not a place to wait at)
export function seekBy(current, duration, delta) {
  const end = Number.isFinite(duration) && duration > 0 ? duration - 0.05 : Infinity;
  return Math.max(0, Math.min(end, current + delta));
}

// the current slide's clip: the one playing, else the first
export function pickClip(w = globalThis) {
  const on = [...(w[PLAYERS] || [])].filter((p) => { try { return p.active() && p.video(); } catch { return false; } });
  return on.find((p) => !p.video().paused) || on[0] || null;
}

export function installClipKeys({ win = globalThis, isPresenter = () => false } = {}) {
  const w = win;
  if (w[SLOT]) return w[SLOT];
  let channel = null;
  const act = (msg) => {
    const p = pickClip(w);
    if (!p) return;
    if (msg.type === 'toggle') return p.toggle(typeof msg.shown === 'boolean' ? msg.shown : !p.shown());
    const v = p.video();
    p.seek(seekBy(v.currentTime || 0, v.duration, msg.delta));
  };
  const post = (msg) => { try { channel?.postMessage(msg); } catch { /* closed */ } };
  try {
    channel = new w.BroadcastChannel('slidev-stage:clip');
    channel.onmessage = (m) => {
      const d = m.data;
      if (!d || !(d.type === 'toggle' || (d.type === 'seek' && Number.isFinite(d.delta)))) return;
      act(d);
      // a flip from the presenter's window: the audience's window says the state it made, and the others take it
      const mine = d.type === 'toggle' && typeof d.shown !== 'boolean' && !isPresenter() ? pickClip(w) : null;
      if (mine) post({ type: 'toggle', shown: !!mine.shown() });
    };
  } catch { /* no BroadcastChannel: the keys act in this window only */ }
  const onKey = (e) => {
    const k = clipKey(e);
    if (!k) return;
    if (e.repeat && k === 'toggle') return;
    // a clip is here: the press is taken, the slide's own listeners do not see it; none: it still goes to the other windows
    if (pickClip(w)) { e.preventDefault(); e.stopImmediatePropagation(); }
    // The audience's clip is what V is for. From the audience's window a toggle goes to the others as the state it makes
    // (their clips may stand otherwise). From the presenter's it goes as a flip, which the audience's window answers with
    // its state: the presenter's own player may have come in after an earlier V, hidden while the audience's bar showed,
    // and the state it would make of its own was the audience's already (CI 49660784096: the bar stayed)
    const mine = pickClip(w);
    const msg = k === 'toggle' ? (mine && !isPresenter() ? { type: 'toggle', shown: !mine.shown() } : { type: 'toggle' }) : { type: 'seek', delta: k === 'back' ? -CLIP_STEP_S : CLIP_STEP_S };
    act(msg);
    post(msg);
  };
  w.addEventListener?.('keydown', onKey, true);
  const uninstall = () => {
    w.removeEventListener?.('keydown', onKey, true);
    try { channel?.close(); } catch { /* closed */ }
    delete w[SLOT];
  };
  w[SLOT] = uninstall;
  return uninstall;
}
