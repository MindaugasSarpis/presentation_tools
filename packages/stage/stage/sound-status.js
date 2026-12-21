// The sound's state where the presenter can see it (LPPM, 21 Dec 2026: the clips sounded, the music did not, and
// nothing on any screen said so). The music (stage/soundtrack.js) is an <audio> element that plays in the audience's
// window only; a browser that wants a press for sound refuses its play(), and up to rc.10 that refusal was a console
// line, the music waiting for the next press in the audience's window. A press in the presenter's window never counts.
//
// - The audience's window reports the music: playing (the track, its level), refused (waiting for a press there),
//   held (the presenter paused the clip), paused, or none; the effects' context's state; the output the sound goes to
//   (stage/sound.js watchOutputs). Over the BroadcastChannel `slidev-stage:sound`, on every change and every 2 s.
// - The presenter's window shows it as one line, bottom left above the mode's corner label (`.stage-sound-status`,
//   data-state the music's), and says when no audience window has reported for 5 s.
// - The audience's window, while the music is refused, shows "Click once to enable sound" (`.stage-sound-hint`); the
//   next press there plays the music (stage/soundtrack.js installMusicPress) and the hint goes. Neither shows under the
//   recorder (`__stageMaxDt`) or in print.
// - A change of the machine's audio outputs moves what is playing to the new default (followMedia): an element with
//   setSinkId gets setSinkId('') (Chromium, Firefox); the music's element without it (Safari) is loaded again and plays
//   on from where it was. A clip without setSinkId is left as it is (a reload would show).
// `stage.sound.labels` words the line and the hint (STATUS_LABELS' keys, as the badge's).
import { shared } from './shared.js';
import { watchOutputs, effectsContext } from './sound.js';

export const SOUND_CHANNEL = 'slidev-stage:sound';
export const HEARTBEAT_MS = 2000;
export const STALE_MS = 5000;
export const STATUS_LABELS = {
  enable: 'Click once to enable sound',
  musicPlaying: 'Music: {track}, {level} %',
  musicRefused: 'Music refused by the browser: click once in the audience window',
  musicHeld: 'Music: held with the clip',
  musicPaused: 'Music: paused',
  musicNone: 'Music: none',
  effectsHeld: 'effects held until a press in the audience window',
  outputIs: 'output {name}',
  noAudience: 'Sound: no audience window',
};
const labelsOf = (labels) => ({ ...STATUS_LABELS, ...(labels && typeof labels === 'object' ? labels : {}) });
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));
const fileOf = (src) => String(src || '').split(/[?#]/)[0].split('/').pop();

// The presenter's line for a report (pure). report: { music, track, level, effects, output, at }, null when no audience
// window has reported; now: Date.now(). → { text, state }
export function statusText(report, labels = {}, now = Date.now()) {
  const L = labelsOf(labels);
  if (!report || now - (report.at || 0) > STALE_MS) return { text: L.noAudience, state: 'none' };
  const state = report.music || 'none';
  const head = state === 'playing' ? fill(L.musicPlaying, { track: fileOf(report.track), level: Math.round((report.level ?? 1) * 100) })
    : state === 'refused' ? L.musicRefused : state === 'held' ? L.musicHeld : state === 'paused' ? L.musicPaused : L.musicNone;
  const parts = [head];
  if (report.effects && report.effects !== 'running' && report.effects !== 'none') parts.push(L.effectsHeld);
  if (report.output) parts.push(fill(L.outputIs, { name: report.output }));
  return { text: parts.join(' · '), state };
}

// Move what plays to the system's default output (pure over its elements). list: media elements; reload: load the ones
// without setSinkId again and play on from their time (the music's). → how many were moved
export function followMedia(list, { reload = false } = {}) {
  let moved = 0;
  for (const e of list || []) {
    if (!e || e.paused || e.ended) continue;
    if (typeof e.setSinkId === 'function') {
      try { Promise.resolve(e.setSinkId('')).catch(() => {}); } catch { /* gone */ }
      moved++;
      continue;
    }
    if (!reload || typeof e.load !== 'function') continue;
    const t = e.currentTime;
    const again = () => {
      e.removeEventListener?.('loadedmetadata', again);
      try { e.currentTime = t; } catch { /* not seekable: from its top */ }
      try { e.play()?.catch?.(() => {}); } catch { /* refused: the next press */ }
    };
    e.addEventListener?.('loadedmetadata', again);
    try { e.load(); } catch { /* gone */ }
    moved++;
  }
  return moved;
}

const S = () => shared('sound-status', () => ({ report: { music: 'none', track: null, level: null, effects: 'none', output: '', at: 0 }, installed: null, sinks: [] }));
const musicTracks = () => globalThis[Symbol.for('slidev-addon-stage/music')]?.m?.tracks?.() || [];

// What the music says of itself (stage/soundtrack.js createMusic's `report`): { music, track?, level? }. In any window;
// only the audience's sends it on.
export function reportMusic(patch) {
  const s = S();
  Object.assign(s.report, patch);
  s.installed?.changed?.();
}
export const soundReport = () => ({ ...S().report });

// installSoundStatus({ labels, isPresenter, isPrint, win, mediaDevices }) → uninstall(). Once a window (setup/main.ts).
export function installSoundStatus({ labels = {}, isPresenter = () => false, isPrint = () => false, win = globalThis, mediaDevices = globalThis.navigator?.mediaDevices } = {}) {
  const s = S();
  if (s.installed) return s.installed.uninstall;
  const L = labelsOf(labels);
  const quiet = () => !!win.__stageMaxDt || isPrint();
  let channel = null, heard = null, line = null, hint = null, beat = 0, tick = 0;
  const doc = () => win.document;
  const el = (cls, css) => {
    const d = doc(); if (!d?.body) return null;
    const e = d.createElement('div');
    e.className = cls;
    Object.assign(e.style, { position: 'fixed', zIndex: 2147483000, color: '#fff', pointerEvents: 'none', font: '600 12px/1.3 system-ui, sans-serif', ...css });
    d.body.appendChild(e);
    return e;
  };
  const audience = () => !isPresenter() && !isPrint();

  // ---- the audience's window: send, and the hint ----
  const send = () => {
    if (!audience()) return;
    const c = effectsContext(), cur = globalThis[Symbol.for('slidev-addon-stage/music')]?.m?.current;
    s.report.effects = c ? c.state : 'none';
    if (s.report.music === 'playing' && cur) s.report.level = cur.level;   // a fade's target, as the slide wrote it
    s.report.at = Date.now();
    try { channel?.postMessage({ type: 'report', report: { ...s.report } }); } catch { /* closed */ }
  };
  const drawHint = () => {
    const want = audience() && !quiet() && s.report.music === 'refused';
    if (!want) { if (hint) hint.style.display = 'none'; return; }
    if (!hint || !hint.isConnected) hint = el('stage-sound-hint', { left: '50%', bottom: '28px', transform: 'translateX(-50%)', padding: '8px 16px', borderRadius: '6px', background: 'rgba(0,0,0,0.78)', font: '600 18px/1.3 system-ui, sans-serif' });
    if (!hint) return;
    hint.textContent = L.enable;
    hint.style.display = '';
  };
  const onPress = () => { if (hint) hint.style.display = 'none'; };

  // ---- the presenter's window: the line ----
  const drawLine = () => {
    if (!isPresenter() || quiet()) { if (line) line.style.display = 'none'; return; }
    if (!line || !line.isConnected) line = el('stage-sound-status', { left: '12px', bottom: '36px', padding: '2px 8px', borderRadius: '4px', background: 'rgba(0,0,0,0.72)', opacity: '0.9', maxWidth: '60vw', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' });
    if (!line) return;
    const { text, state } = statusText(heard, labels);
    line.textContent = text;
    line.dataset.state = state;
    line.style.background = state === 'refused' || state === 'none' ? 'rgba(150,20,20,0.85)' : 'rgba(0,0,0,0.72)';
    line.style.display = '';
  };

  const changed = () => { send(); drawHint(); };
  try {
    channel = new win.BroadcastChannel(SOUND_CHANNEL);
    channel.onmessage = (m) => {
      const d = m.data;
      if (d?.type === 'report' && d.report) { heard = d.report; drawLine(); }
      if (d?.type === 'ask') send();
    };
  } catch { /* no BroadcastChannel: the presenter's line says no audience window */ }
  try { channel?.postMessage({ type: 'ask' }); } catch { /* closed */ }
  beat = setInterval(() => { send(); drawLine(); }, HEARTBEAT_MS);
  tick = setTimeout(drawLine, 300);
  win.addEventListener?.('keydown', onPress, true); win.addEventListener?.('pointerdown', onPress, true);

  // ---- the outputs ----
  const offOutputs = watchOutputs({
    mediaDevices,
    onChange: (name) => {
      s.report.output = name || '';
      const music = musicTracks().map((t) => t.e);
      const clips = [...(doc()?.querySelectorAll?.('video,audio') || [])].filter((e) => !music.includes(e));
      followMedia(music, { reload: true });
      followMedia(clips);
      changed();
    },
  });

  const uninstall = () => {
    clearInterval(beat); clearTimeout(tick); offOutputs();
    win.removeEventListener?.('keydown', onPress, true); win.removeEventListener?.('pointerdown', onPress, true);
    try { channel?.close(); } catch { /* closed */ }
    line?.remove(); hint?.remove();
    s.installed = null;
  };
  s.installed = { changed, uninstall };
  changed();
  return uninstall;
}
