// What on the page is still moving besides the world's forms: a hand-over in progress (the takeover's still
// dissolving onto its grains, its grains being placed). The space's `busy` (formsBusy) reads it, so the stage's
// `assembled` (its probe state) is false meanwhile, and the headless tools that wait for a slide to stand still
// (slidev-stage-shots' settle, slidev-stage-record's) wait for it too, instead of photographing a hand-over half
// done (rc.7: shots jumped the still's dissolve to its end over grains not yet revealed: a black slide).
//
//   const release = holdBusy({ maxMs: 20000 })   busy until release() (or maxMs, so a hand-over that never ends
//                                                cannot hold a tool for ever)
//   pageBusy()                                   anything held
const holds = (globalThis.__stageBusy ||= new Set());
export function holdBusy({ maxMs = 20000 } = {}) {
  const token = {};
  holds.add(token);
  const t = setTimeout(() => holds.delete(token), maxMs);
  return () => { clearTimeout(t); holds.delete(token); };
}
export const pageBusy = () => holds.size > 0;
