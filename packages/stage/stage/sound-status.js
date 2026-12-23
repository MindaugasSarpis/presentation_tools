// The sound's state where the presenter can see it (LPPM, 21 Dec 2026: the clips sounded, the music did not, and
// nothing on any screen said so). The music (stage/soundtrack.js) is an <audio> element that plays in the audience's
// window only; a browser that wants a press for sound refuses its play(), and up to rc.10 that refusal was a console
// line, the music waiting for the next press in the audience's window. A press in the presenter's window never counts.
//
// - The audience's window reports the music: playing (the track, its level), refused (waiting for a press there),
//   held (the presenter paused the clip), paused, stalled (rc.11: it should play and its clock stands still, or a reload
//   failed; the music loads it again, stage/soundtrack.js createMusic's watch; `press` once its quick tries are spent:
//   it goes on trying every 12 s, and the line and the hint ask for a press in the audience's window), or none; the effects' context's state; the output the sound goes to
//   (stage/sound.js watchOutputs). Over the BroadcastChannel `slidev-stage:sound`, on every change and every 2 s.
// - The presenter's window shows it as one line, bottom left above the mode's corner label (`.stage-sound-status`,
//   data-state the music's), and says when no audience window has reported for 5 s.
// - The audience's window, while the music is refused, shows "Click once to enable sound" (`.stage-sound-hint`); the
//   next press there plays the music (stage/soundtrack.js installMusicPress) and the hint goes. Neither shows under the
//   recorder (`__stageMaxDt`) or in print.
// - A change of the machine's audio outputs moves what is playing to the new default: the music's current track
//   (stage/soundtrack.js createMusic's follow) and the clips (followMedia). An element with setSinkId is sent to the
//   'default' device and back to its own sink (resink): a setSinkId to the sink it already has does nothing, by the
//   spec, and an element on the default sink ('') may or may not follow the system's default by itself. Not yet heard
//   on the Mac over HDMI: the Shift+C check's tones are the test there. The music's element without setSinkId (Safari)
//   is loaded again and plays on from where it was; a clip without it is left as it is (a reload would show).
// - (rc.10, after LPPM) The audience's report says whether that window has had a press (`armed`, from
//   navigator.userActivation; null where the browser does not say). The presenter's line says so in red from the cover
//   on ("no press in the audience window yet"), and the audience's window shows the hint while a presenter's window is
//   open (it asks every HEARTBEAT_MS) and no press has come: in the presenter view the presses go to the presenter's
//   window and the music, played in the audience's, waited for a press that never came there. A deck run in one window
//   shows no hint before its first press: that press is the presenter's. The player (slidev-addon-videos,
//   components/video-dust/sound-owner.js) reads `armed` too: the presenter's window plays its clips muted while an armed
//   audience window reports, so each clip is heard once, from the window the room sees.
// `stage.sound.labels` words the line and the hint (STATUS_LABELS' keys, as the badge's); without them, the words of
// the deck's language (`stage.sound.lang`, else `stage.check.lang`, `stage.lang`, the deck's `lang`): English or
// Lithuanian.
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
  musicStalled: 'Music stopped at {time} ({track}): loading it again',
  musicStalledWait: 'Music stopped at {time} ({track}), no data: loading it again',
  musicStalledPress: 'Music stopped at {time} ({track}): still trying; click once in the audience window',
  musicStalledWaitPress: 'Music stopped at {time} ({track}), no data: still trying; click once in the audience window',
  restart: 'Click once to start the music again',
  musicNone: 'Music: none',
  unarmed: 'No press in the audience window yet: click once there',
  effectsHeld: 'effects held until a press in the audience window',
  outputIs: 'output {name}',
  noAudience: 'Sound: no audience window',
};
// The audience's window is the projector's (check-run.js says it so)
export const STATUS_LABELS_LT = {
  enable: 'Spustelėkite kartą, kad įjungtumėte garsą',
  musicPlaying: 'Muzika: {track}, {level} %',
  musicRefused: 'Naršyklė neleido muzikos: spustelėkite kartą projektoriaus lange',
  musicHeld: 'Muzika: sustabdyta kartu su klipu',
  musicPaused: 'Muzika: sustabdyta',
  musicStalled: 'Muzika sustojo ties {time} ({track}): įkeliama iš naujo',
  musicStalledWait: 'Muzika sustojo ties {time} ({track}), nėra duomenų: įkeliama iš naujo',
  musicStalledPress: 'Muzika sustojo ties {time} ({track}): vis dar bandoma; spustelėkite kartą projektoriaus lange',
  musicStalledWaitPress: 'Muzika sustojo ties {time} ({track}), nėra duomenų: vis dar bandoma; spustelėkite kartą projektoriaus lange',
  restart: 'Spustelėkite kartą, kad muzika vėl grotų',
  musicNone: 'Muzikos nėra',
  unarmed: 'Projektoriaus lange dar nespustelėta: spustelėkite jame kartą',
  effectsHeld: 'efektai laukia paspaudimo projektoriaus lange',
  outputIs: 'išvestis {name}',
  noAudience: 'Garsas: projektoriaus langas neatsako',
};
const labelsOf = (labels, lang) => ({ ...STATUS_LABELS, ...(lang === 'lt' ? STATUS_LABELS_LT : {}), ...(labels && typeof labels === 'object' ? labels : {}) });
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));
const fileOf = (src) => String(src || '').split(/[?#]/)[0].split('/').pop();
const clockOf = (s) => { const n = Math.max(0, Math.floor(Number(s) || 0)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };

// The presenter's line for a report (pure). report: { music, track, level, effects, output, armed, at }, null when no
// audience window has reported; now: Date.now(). → { text, state }: state the music's, 'absent' when no audience window
// has reported for STALE_MS, 'unarmed' when it has had no press and no music plays or is refused there
export function statusText(report, labels = {}, now = Date.now(), lang) {
  const L = labelsOf(labels, lang);
  if (!report || now - (report.at || 0) > STALE_MS) return { text: L.noAudience, state: 'absent' };
  let state = report.music || 'none';
  if (report.armed === false && (state === 'none' || state === 'paused')) state = 'unarmed';
  const head = state === 'unarmed' ? L.unarmed : state === 'playing' ? fill(L.musicPlaying, { track: fileOf(report.track), level: Math.round((report.level ?? 1) * 100) })
    : state === 'refused' ? L.musicRefused : state === 'held' ? L.musicHeld : state === 'paused' ? L.musicPaused
    : state === 'stalled' ? fill(report.data === false ? (report.press ? L.musicStalledWaitPress : L.musicStalledWait) : (report.press ? L.musicStalledPress : L.musicStalled), { time: clockOf(report.stalledAt), track: fileOf(report.track) }) : L.musicNone;
  const parts = [head];
  if (report.effects && report.effects !== 'running' && report.effects !== 'none') parts.push(L.effectsHeld);
  if (report.output) parts.push(fill(L.outputIs, { name: report.output }));
  return { text: parts.join(' · '), state };
}

// An element with setSinkId to the 'default' device and back to the sink it had ('' the system's default): the detour
// makes the browser open the output again. A browser that refuses 'default' leaves it where it was. → the promise
export function resink(e) {
  const was = typeof e?.sinkId === 'string' ? e.sinkId : '';
  return Promise.resolve()
    .then(() => (was === '' ? e.setSinkId('default') : e.setSinkId('')))
    .catch(() => {})
    .then(() => e.setSinkId(was))
    .catch(() => {});
}

// Move what plays to the system's default output (pure over its elements). list: media elements; reload: load the ones
// without setSinkId again and play on from their time. → how many were moved. The music's tracks go by createMusic's
// follow instead (it knows which track is going, held or being primed, and reports a failed reload).
export function followMedia(list, { reload = false } = {}) {
  let moved = 0;
  for (const e of list || []) {
    if (!e || e.paused || e.ended) continue;
    if (typeof e.setSinkId === 'function') {
      try { resink(e); } catch { /* gone */ }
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

const S = () => shared('sound-status', () => ({ report: { music: 'none', track: null, level: null, effects: 'none', output: '', armed: null, at: 0 }, installed: null, sinks: [] }));
// whether a window has had a press (navigator.userActivation), null where the browser does not say
export const armedIn = (win) => { const u = win?.navigator?.userActivation; return u ? !!u.hasBeenActive : null; };
const musicOf = () => globalThis[Symbol.for('slidev-addon-stage/music')]?.m || null;
const musicTracks = () => musicOf()?.tracks?.() || [];

// What the music says of itself (stage/soundtrack.js createMusic's `report`): { music, track?, level? }. In any window;
// only the audience's sends it on.
export function reportMusic(patch) {
  const s = S();
  Object.assign(s.report, patch);
  s.installed?.changed?.();
}
export const soundReport = () => ({ ...S().report });
// Draw the line and the hint again for the route there is now (setup/main.ts, after each route change: the presenter's
// route and /print are a router's push in the same window, no hashchange)
export const refreshSoundStatus = () => S().installed?.redraw?.();

const PRINT_CSS = '@media print { .stage-sound-hint, .stage-sound-status { display: none !important; } }';

// installSoundStatus({ labels, lang, isPresenter, isPrint, win, mediaDevices }) → uninstall(). Once a window (setup/main.ts).
export function installSoundStatus({ labels = {}, lang, isPresenter = () => false, isPrint = () => false, win = globalThis, mediaDevices = globalThis.navigator?.mediaDevices } = {}) {
  const s = S();
  if (s.installed) return s.installed.uninstall;
  const L = labelsOf(labels, lang);
  const quiet = () => !!win.__stageMaxDt || isPrint();
  let channel = null, heard = null, line = null, hint = null, beat = 0, tick = 0, presenterAt = 0;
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
    const c = effectsContext(), cur = musicOf()?.current;
    s.report.effects = c ? c.state : 'none';
    s.report.armed = armedIn(win);
    if (s.report.music === 'playing' && cur) s.report.level = cur.level;   // a fade's target, as the slide wrote it
    s.report.at = Date.now();
    try { channel?.postMessage({ type: 'report', report: { ...s.report } }); } catch { /* closed */ }
  };
  const drawHint = () => {
    // refused; stalled with its quick tries spent (rc.11 review: a press here tries at once); or (a presenter's window
    // open) no press here yet
    const unarmed = armedIn(win) === false && presenterAt > 0 && Date.now() - presenterAt <= STALE_MS;
    const stuck = s.report.music === 'stalled' && !!s.report.press;
    const want = audience() && !quiet() && (s.report.music === 'refused' || stuck || unarmed);
    if (!want) { if (hint) hint.style.display = 'none'; return; }
    if (!hint || !hint.isConnected) hint = el('stage-sound-hint', { left: '50%', bottom: '28px', transform: 'translateX(-50%)', padding: '8px 16px', borderRadius: '6px', background: 'rgba(0,0,0,0.78)', font: '600 18px/1.3 system-ui, sans-serif' });
    if (!hint) return;
    hint.textContent = stuck && s.report.music !== 'refused' ? L.restart : L.enable;
    hint.style.display = '';
  };
  // a press: the hint goes, and the presenter hears at once that this window has had one
  const onPress = () => { if (hint) hint.style.display = 'none'; send(); };

  // ---- the presenter's window: the line ----
  const drawLine = () => {
    if (!isPresenter() || quiet()) { if (line) line.style.display = 'none'; return; }
    if (!line || !line.isConnected) line = el('stage-sound-status', { left: '12px', bottom: '36px', padding: '2px 8px', borderRadius: '4px', background: 'rgba(0,0,0,0.72)', opacity: '0.9', maxWidth: '60vw', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' });
    if (!line) return;
    const { text, state } = statusText(heard, L);
    line.textContent = text;
    line.dataset.state = state;
    // red for what needs the presenter: the music refused, or no audience window; a deck or a part without music is not
    line.style.background = state === 'refused' || state === 'absent' || state === 'unarmed' || state === 'stalled' ? 'rgba(150,20,20,0.85)' : 'rgba(0,0,0,0.72)';
    line.style.display = '';
  };

  const changed = () => { send(); drawHint(); };
  // printing (Cmd+P, /print) hides both whatever was drawn last
  let style = null;
  try { const d = doc(); if (d?.head) { style = d.createElement('style'); style.textContent = PRINT_CSS; d.head.appendChild(style); } } catch { /* no document */ }
  try {
    channel = new win.BroadcastChannel(SOUND_CHANNEL);
    channel.onmessage = (m) => {
      const d = m.data;
      if (d?.type === 'report' && d.report) { heard = d.report; drawLine(); }
      if (d?.type === 'ask') { if (d.from === 'presenter') presenterAt = Date.now(); send(); drawHint(); }
    };
  } catch { /* no BroadcastChannel: the presenter's line says no audience window */ }
  const ask = () => { try { channel?.postMessage({ type: 'ask', ...(isPresenter() && !quiet() ? { from: 'presenter' } : {}) }); } catch { /* closed */ } };
  ask();
  // the presenter's window asks on every beat: the audience's knows it is there (its hint), and answers
  beat = setInterval(() => { if (isPresenter()) ask(); send(); drawLine(); drawHint(); }, HEARTBEAT_MS);
  tick = setTimeout(drawLine, 300);
  win.addEventListener?.('keydown', onPress, true); win.addEventListener?.('pointerdown', onPress, true);

  // ---- the outputs ----
  const offOutputs = watchOutputs({
    mediaDevices,
    onChange: (name) => {
      s.report.output = name || '';
      const music = musicTracks().map((t) => t.e);
      const clips = [...(doc()?.querySelectorAll?.('video,audio') || [])].filter((e) => !music.includes(e));
      if (audience()) musicOf()?.follow?.();
      followMedia(clips);
      changed();
    },
  });

  const uninstall = () => {
    clearInterval(beat); clearTimeout(tick); offOutputs();
    win.removeEventListener?.('keydown', onPress, true); win.removeEventListener?.('pointerdown', onPress, true);
    try { channel?.close(); } catch { /* closed */ }
    line?.remove(); hint?.remove(); style?.remove();
    s.installed = null;
  };
  s.installed = { changed, uninstall, redraw: () => { changed(); drawLine(); } };
  changed();
  return uninstall;
}
