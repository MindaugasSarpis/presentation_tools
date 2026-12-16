// A dip: the page goes to black for a change of place inside the world, where no clip covers the camera's cut.
//
//   space: { dip: true }                          0.5 s down, 1.1 s held black, 1.6 s up
//   space: { dip: { down: 0.7, hold: 0.9, up: 1.6 } }
//
// The stage draws the black over the slide (StageDip.vue, from the addon's global-top layer), holds the camera where
// the slide before left it until the page is black, then cuts to the slide's pose (or its path, at the path's time
// since the slide's opening: keys from `down` on are reached under the black), applies the slide's steps when the page
// is black (a form set to 0 goes out unseen), and marks html[data-stage-dip] down → hold → open, so words come in as
// the black opens (`.stage-after-dip`). Only the audience's window dips; print and the overview never do.
// From MasterTalk's and LPPM's <BlackDip> (Dec 2026), which needed the slide before's last pose copied as three hold
// keys, CSS to hold back the words, and a form's step left on so it would not vanish before the black covered it.
export const DIP = { down: 0.5, hold: 1.1, up: 1.6 };

const sec = (v, d) => { const n = Number(v); return v !== null && v !== '' && typeof v !== 'boolean' && Number.isFinite(n) && n >= 0 ? n : d; };

// a slide's `space.dip` → { down, hold, up } in seconds, or null
export function dipOf(v) {
  if (v === true) return { ...DIP };
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  return { down: sec(v.down, DIP.down), hold: sec(v.hold, DIP.hold), up: sec(v.up, DIP.up) };
}

// where a dip stands `s` seconds after the slide's opening: 'down' (going black), 'hold' (black), 'open' (opening, then open)
export function dipPhase(d, s) {
  if (!d) return null;
  if (s < d.down) return 'down';
  if (s < d.down + d.hold) return 'hold';
  return 'open';
}
