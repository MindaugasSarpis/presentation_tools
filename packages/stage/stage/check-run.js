// The check (Shift+C, or `?check` in the address): what a presenter runs on a venue's machine before
// the talk. StageCheck.vue measures (the GPU, a 5 s render of the heaviest scene, a test tone, a clip
// download, the screen); this file scores the measurements, holds every word the overlay shows, in
// English and Lithuanian (`stage.check.lang`), and reads the keys. Pure, so node holds it to account
// (test/check-run.test.mjs); the page's behaviour is the venue suite's `check-opens-on-key`.
//
// scoreCheck({ gl, frames, tone, output, clips, screen, hasPlates, lang })
//   gl      probeGL()'s answer, with `tier` = the tier the frames were measured at (the world's now; before a
//           world runs, the deck's pin or pickTier)
//   frames  frame times (ms) of the 5 s render; [] when the world did not run
//   guardStepped  the frame guard lowered the resolution during the render: scored as the ≤ 40 ms band
//   tone    'heard' (both tones: the music's <audio>, then the effects' context) | 'music-only' | 'effects-only' |
//           'not-heard' | 'blocked' (the browser kept the context suspended) | 'music-refused' (the browser refused
//           the music's play()) | 'skipped';
//           output: the output's label ('' → "system default")
//   clips   { bytesPerS, local, via: 'clip' | 'site', offline }: a 2 MB range fetch of a clip, else (the clip
//           host refuses a timed read: GitHub's release assets send no CORS header) of the deck's own server;
//           local files on file://
//   screen  { width, height, hz } in device pixels
// → { lines: [{ key, status: ok | weak | failed, text }] (gpu, speed, sound, clips, screen),
//     recommend: live | recorded | light, tier: 0..3, median }
// The world decides the mode: median ≤ 20 ms → live at the tier as probed; ≤ 40 ms → live, one tier
// down (or ≤ 20 ms with the frame guard stepping in); slower, no frames, or no WebGL2 → recorded where the deck
// has plates, else light. Never a tier above the one measured: a tier the machine lowered stays lowered. The tone, the
// clips and the screen are said, not decided on: the presenter reads them.
import { grainsOf } from './budget.js';

export const CHECK_CHANNEL = 'slidev-stage:check';
const MAX_TIER = 3;
export const CHECK_MS = { fast: 20, slow: 40, clipsBytesPerS: 1.5e6, screenWidth: 1920, screenHeight: 1080, screenHz: 50 };   // the decks are made for 1920 × 1080 (owner, 3 Dec)

// Every word on the overlay. The two sets hold the same keys (the test says so).
export const STRINGS = {
  en: {
    title: 'Check',
    lineGpu: 'Graphics', lineSpeed: '3D speed', lineSound: 'Sound', lineClips: 'Clips', lineScreen: 'Screen',
    pending: '…',
    gpuOk: 'WebGL2', gpuSoftware: 'WebGL2, software rendering',
    gpuNone: 'No WebGL2: the 3D world cannot run here',
    gpuNoFloat: 'WebGL2 without float targets: the 3D world cannot run here',
    speedOk: '{ms} per frame at {quality}', speedWeak: '{ms} per frame at {quality}: one step lighter',
    speedGuard: '{ms} per frame at {quality}, after the frame guard lowered the resolution: one step lighter',
    speedSlow: '{ms} per frame at {quality}: too slow for the 3D world', speedNone: 'Not measured: the 3D world is not running',
    fullQuality: 'full quality', qualityStep: 'step {n} of 3', lighter: 'lighter (step {n} of 3)',
    speedRunning: 'Measuring for 5 s …',
    toneAsk: 'Two tones on {output}: the music’s, then the effects’.', question: 'Heard both? Y – yes, 1 – only the first, 2 – only the second, N – none',
    soundHeard: 'Heard on {output}', soundNotHeard: 'Not heard on {output}: check the sound output, then press Shift+C again',
    soundBlocked: 'The browser holds the sound: press a key in the projected window, then Shift+C',
    soundSkipped: 'Not tested', systemDefault: 'system default',
    soundMusicOnly: 'Music heard, effects not, on {output}: press a key in the projected window, then Shift+C',
    soundEffectsOnly: 'Effects heard, music not, on {output}: check the sound output and the browser tab’s sound, then Shift+C',
    soundMusicRefused: 'The browser refused the music: click once in the projected window, then Shift+C',
    clipsRunning: 'Timing a download …', clipsLocal: 'Local files', clipsOk: '{rate}',
    clipsSlow: '{rate}: slow, use the zip', clipsNone: 'Could not be reached: use the zip',
    clipsSite: '{rate} from the deck’s own server (the clips themselves could not be timed)',
    clipsOffline: 'Offline: use the zip',
    screenText: '{w} × {h}', screenHz: '{w} × {h}, {hz}', screenSmall: '{screen} — the deck is made for 1920 × 1080',
    recommended: 'Recommended',
    live: 'Live', recorded: 'Recorded', light: 'Light',
    keyAccept: 'accepts', keyClose: 'closes (and leaves full screen)',
    ready: 'Enter starts the check, Esc closes it',
    waitAudience: 'Measuring in the projected window …',
    noAudience: 'The projected window did not answer: open the deck there and press Shift+C in it',
  },
  lt: {
    title: 'Patikra',
    lineGpu: 'Grafika', lineSpeed: '3D greitis', lineSound: 'Garsas', lineClips: 'Vaizdo įrašai', lineScreen: 'Ekranas',
    pending: '…',
    gpuOk: 'WebGL2', gpuSoftware: 'WebGL2, programinis atvaizdavimas',
    gpuNone: 'Nėra WebGL2: 3D pasaulis čia neveiks',
    gpuNoFloat: 'WebGL2 be slankiojo kablelio tekstūrų: 3D pasaulis čia neveiks',
    speedOk: '{ms} vienam kadrui, {quality}', speedWeak: '{ms} vienam kadrui, {quality}: viena pakopa lengviau',
    speedGuard: '{ms} vienam kadrui, {quality}, kadrų sargui sumažinus raišką: viena pakopa lengviau',
    speedSlow: '{ms} vienam kadrui, {quality}: 3D pasauliui per lėta', speedNone: 'Neišmatuota: 3D pasaulis neveikia',
    fullQuality: 'pilna kokybė', qualityStep: 'pakopa {n} iš 3', lighter: 'lengvesnė (pakopa {n} iš 3)',
    speedRunning: 'Matuojama 5 s …',
    toneAsk: 'Du tonai per {output}: muzikos, tada efektų.', question: 'Girdite abu? Y – taip, 1 – tik pirmą, 2 – tik antrą, N – nė vieno',
    soundHeard: 'Girdimas per {output}', soundNotHeard: 'Negirdimas per {output}: patikrinkite garso išvestį ir vėl paspauskite Shift+C',
    soundBlocked: 'Naršyklė neleidžia garso: paspauskite bet kurį klavišą projektoriaus lange, tada Shift+C',
    soundSkipped: 'Netikrinta', systemDefault: 'numatytąją sistemos išvestį',
    soundMusicOnly: 'Muzika girdima, efektai ne, per {output}: paspauskite bet kurį klavišą projektoriaus lange, tada Shift+C',
    soundEffectsOnly: 'Efektai girdimi, muzika ne, per {output}: patikrinkite garso išvestį ir naršyklės kortelės garsą, tada Shift+C',
    soundMusicRefused: 'Naršyklė neleido muzikos: spustelėkite kartą projektoriaus lange, tada Shift+C',
    clipsRunning: 'Matuojamas atsisiuntimas …', clipsLocal: 'Vietiniai failai', clipsOk: '{rate}',
    clipsSlow: '{rate}: per lėta, naudokite ZIP archyvą', clipsNone: 'Nepasiekiami: naudokite ZIP archyvą',
    clipsSite: '{rate} iš pristatymo serverio (pačių įrašų išmatuoti nepavyko)',
    clipsOffline: 'Nėra interneto: naudokite ZIP archyvą',
    screenText: '{w} × {h}', screenHz: '{w} × {h}, {hz}', screenSmall: '{screen} – pranešimas sukurtas 1920 × 1080 ekranui',
    recommended: 'Rekomenduojama',
    live: 'Gyvai', recorded: 'Įrašas', light: 'Lengvas',
    keyAccept: 'priima', keyClose: 'uždaro (ir išjungia viso ekrano režimą)',
    ready: 'Enter pradeda patikrą, Esc uždaro',
    waitAudience: 'Matuojama projektoriaus lange …',
    noAudience: 'Projektoriaus langas neatsako: atidarykite pristatymą jame ir ten paspauskite Shift+C',
  },
};

// the set for a language (English for one it does not know), the deck's mode labels over the mode names
export function checkStrings(lang = 'en', labels = {}) {
  const s = STRINGS[lang] || STRINGS.en;
  const own = {};
  if (labels && typeof labels === 'object') for (const k of ['live', 'recorded', 'light']) if (typeof labels[k] === 'string' && labels[k]) own[k] = labels[k];
  return { ...s, ...own };
}
export const fill = (text, vals = {}) => String(text).replace(/\{(\w+)\}/g, (m, k) => (vals[k] != null ? String(vals[k]) : m));

// a number as the language writes it, with its unit: '14.5 ms' / '14,5 ms' (a no-break space in Lithuanian)
function num(v, unit, lang) {
  const r = Math.round(v * 10) / 10;
  const s = String(r);
  return lang === 'lt' ? `${s.replace('.', ',')} ${unit}` : `${s} ${unit}`;
}

export function median(xs) {
  const a = (Array.isArray(xs) ? xs : []).filter(Number.isFinite).slice().sort((x, y) => x - y);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;

// The GPU's name without ANGLE's wrapping: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0
// ps_5_0, D3D11)' → 'NVIDIA GeForce RTX 3060'. A name that is not ANGLE's stays as it is. 60 characters at most.
export function gpuShort(name) {
  let s = String(name || '').trim();
  const m = /^ANGLE \((.*)\)$/.exec(s);
  if (m) {
    const fields = [];
    let depth = 0, cur = '';
    for (const ch of m[1]) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { fields.push(cur.trim()); cur = ''; } else cur += ch;
    }
    fields.push(cur.trim());
    s = fields[1] || fields[0] || s;
    s = s.replace(/\s*\(0x[0-9a-f]+\)/gi, '').replace(/\s+Direct3D.*$/i, '').trim();
    const d3d = /^D3D\d+ \((.*)\)$/.exec(s);
    if (d3d) s = d3d[1].trim();
  }
  return s.slice(0, 60);
}
const clampTier = (t) => Math.max(0, Math.min(MAX_TIER, Math.round(Number(t) || 0)));
// a tier in words: 0 is full quality, the others a step of 3 (the owner does not read tiers)
export const qualityText = (tier, S) => (clampTier(tier) === 0 ? S.fullQuality : fill(S.qualityStep, { n: clampTier(tier) }));
// the recommendation line: 'Recommended: Live, full quality' | 'Live, lighter (step 2 of 3)' | 'Recorded' | 'Light'
export function recommendText(result, S) {
  if (!result) return '';
  const r = result.recommend;
  const what = r === 'live' ? `${S.live}, ${clampTier(result.tier) === 0 ? S.fullQuality : fill(S.lighter, { n: clampTier(result.tier) })}` : S[r];
  return `${S.recommended}: ${what}`;
}

export function scoreCheck({ gl = {}, frames = [], guardStepped = false, tone = 'skipped', output = '', clips = {}, screen = {}, hasPlates = false, lang = 'en', labels } = {}) {
  const S = checkStrings(lang, labels);
  const lines = [];
  // the GPU: WebGL2 with float (or half-float) targets is what the world needs
  const noFloat = gl.float === false && gl.halfFloat === false;
  const usable = !!gl.webgl2 && !noFloat;
  const gpuName = gpuShort(gl.gpu);
  if (!gl.webgl2) lines.push({ key: 'gpu', status: 'failed', text: S.gpuNone });
  else if (noFloat) lines.push({ key: 'gpu', status: 'failed', text: S.gpuNoFloat });
  else if (SOFTWARE.test(String(gl.gpu || ''))) lines.push({ key: 'gpu', status: 'weak', text: `${S.gpuSoftware}${gpuName ? ` · ${gpuName}` : ''}` });
  else lines.push({ key: 'gpu', status: 'ok', text: `${S.gpuOk}${gpuName ? ` · ${gpuName}` : ''}` });
  // the speed of the heaviest scene
  const m = usable ? median(frames) : null;
  const ms = m == null ? '' : num(m, 'ms', lang);
  const quality = qualityText(gl.tier, S);
  // the band: fast, mid (one step lighter; also fast with the frame guard stepping in), slow
  const band = m == null ? 'none' : m <= CHECK_MS.fast && !guardStepped ? 'fast' : m <= CHECK_MS.slow ? 'mid' : 'slow';
  if (band === 'none') lines.push({ key: 'speed', status: 'failed', text: S.speedNone });
  else if (band === 'fast') lines.push({ key: 'speed', status: 'ok', text: fill(S.speedOk, { ms, quality }) });
  else if (band === 'mid') lines.push({ key: 'speed', status: 'weak', text: fill(m <= CHECK_MS.fast ? S.speedGuard : S.speedWeak, { ms, quality }) });
  else lines.push({ key: 'speed', status: 'failed', text: fill(S.speedSlow, { ms, quality }) });
  // the tone, through the output the machine uses now
  const out = String(output || '').trim() || S.systemDefault;
  if (tone === 'heard') lines.push({ key: 'sound', status: 'ok', text: fill(S.soundHeard, { output: out }) });
  else if (tone === 'not-heard') lines.push({ key: 'sound', status: 'failed', text: fill(S.soundNotHeard, { output: out }) });
  else if (tone === 'blocked') lines.push({ key: 'sound', status: 'weak', text: S.soundBlocked });
  // (rc.10) the music's own path, an <audio> element, beside the effects' context: LPPM, 21 Dec 2026, the clips sounded
  // and the music did not
  else if (tone === 'music-only') lines.push({ key: 'sound', status: 'weak', text: fill(S.soundMusicOnly, { output: out }) });
  else if (tone === 'effects-only') lines.push({ key: 'sound', status: 'failed', text: fill(S.soundEffectsOnly, { output: out }) });
  else if (tone === 'music-refused') lines.push({ key: 'sound', status: 'weak', text: S.soundMusicRefused });
  else lines.push({ key: 'sound', status: 'weak', text: S.soundSkipped });
  // the clips: local files, or a download's speed on the web
  const bps = Number(clips?.bytesPerS);
  if (clips?.local) lines.push({ key: 'clips', status: 'ok', text: S.clipsLocal });
  else if (clips?.offline) lines.push({ key: 'clips', status: 'weak', text: S.clipsOffline });
  else if (!(bps > 0)) lines.push({ key: 'clips', status: 'weak', text: S.clipsNone });
  else {
    const rate = num(bps / 1e6, 'MB/s', lang);
    if (bps < CHECK_MS.clipsBytesPerS) lines.push({ key: 'clips', status: 'weak', text: fill(S.clipsSlow, { rate }) });
    else lines.push({ key: 'clips', status: 'ok', text: fill(clips.via === 'site' ? S.clipsSite : S.clipsOk, { rate }) });
  }
  // the screen
  const w = Math.round(Number(screen?.width) || 0), h = Math.round(Number(screen?.height) || 0), hz = Math.round(Number(screen?.hz) || 0);
  // ok at 1920 × 1080 or more; smaller says what the deck is made for; a refresh under 50 Hz is weak too
  const small = w > 0 && h > 0 && (w < CHECK_MS.screenWidth || h < CHECK_MS.screenHeight);
  const screenWeak = small || (hz > 0 && hz < CHECK_MS.screenHz);
  const hzText = lang === 'lt' ? `${hz} Hz` : `${hz} Hz`;
  const screenText = hz > 0 ? fill(S.screenHz, { w, h, hz: hzText }) : fill(S.screenText, { w, h });
  lines.push({ key: 'screen', status: screenWeak ? 'weak' : 'ok', text: small ? fill(S.screenSmall, { screen: screenText }) : screenText });
  // the mode
  const probed = clampTier(gl.tier);
  let recommend, tier;
  if (band === 'fast' || band === 'mid') { recommend = 'live'; tier = band === 'fast' ? probed : Math.min(MAX_TIER, probed + 1); }
  else { recommend = hasPlates ? 'recorded' : 'light'; tier = MAX_TIER; }
  return { lines, recommend, tier, median: m };
}

// The deck's heaviest scene, when `stage.check.slide` does not name one: the slide whose station
// declares the most grains (budget.js grainsOf: an object's `grains`, a galaxy's, the lhcb plugin's).
// slideSpaces: each slide's `space:` frontmatter (null: the pose before carries on). → a slide
// number (1-based), or null when no station declares any (the caller uses the slide on screen).
export function heaviestSlide(space, slideSpaces = []) {
  if (!space || !Array.isArray(space.stations)) return null;
  const stations = new Map(space.stations.map((s) => [String(s?.id), s]));
  const poses = space.poses && typeof space.poses === 'object' ? space.poses : {};
  const weight = new Map();
  const grainsAt = (id) => {
    if (id == null) return 0;
    if (!weight.has(id)) {
      const st = stations.get(id);
      weight.set(id, st ? (st.objects || []).reduce((s, o) => s + (grainsOf(o) || 0), 0) : 0);
    }
    return weight.get(id);
  };
  let at = null, best = 0, bestNo = null;
  slideSpaces.forEach((sp, i) => {
    if (sp && sp.at != null && !Array.isArray(sp.at)) at = String(sp.at);
    const station = at == null ? null : stations.has(at) ? at : (poses[at]?.station != null ? String(poses[at].station) : null);
    const g = grainsAt(station);
    if (g > best) { best = g; bestNo = i + 1; }
  });
  return bestNo;
}

// `?check` (or check=1|true|on|yes) in the address, before or after the #
export function checkInAddress(loc = globalThis.location) {
  if (!loc) return false;
  const q = [loc.search || '', (loc.hash || '').split('?').slice(1).join('?')].join('&');
  return /(^|[?&])check(=(1|true|on|yes))?(&|$)/i.test(q);
}

// A key's meaning in a phase of the check (closed | ready | waiting | measuring | tone | result):
// open (Shift+C, in any phase: again while open runs it again), start (Enter, ready), heard / not-heard
// (Y / N while the tones ask; 1 / 2: only the first, the music's, or only the second, the effects'), accept / live / recorded / light (Enter, 1, 2, 3 on the result), close (Esc),
// swallow (one of the check's keys out of its phase), pass (a slide key: it closes the check and goes on
// to the deck), or null (not the check's: a modified press, a modifier alone, typing in a field, closed).
// Plain `c` is the stage's rebuild key: never the check's.
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'Fn', 'OS']);
export function checkKey(e, phase = 'closed') {
  if (!e || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return null;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return null;
  const k = String(e.key || '');
  if ((k === 'C' || k === 'c') && e.shiftKey) return 'open';   // 'c' with Shift: Caps Lock is on
  if (phase === 'closed' || MODIFIERS.has(k)) return null;
  if (k === 'Escape') return 'close';
  const low = k.toLowerCase();
  if (phase === 'tone' && low === 'y') return 'heard';
  if (phase === 'tone' && low === 'n') return 'not-heard';
  if (phase === 'tone' && k === '1') return 'music-only';
  if (phase === 'tone' && k === '2') return 'effects-only';
  if (phase === 'result' && k === 'Enter') return 'accept';
  if (phase === 'result' && (k === '1' || k === '2' || k === '3')) return ({ 1: 'live', 2: 'recorded', 3: 'light' })[k];
  if (phase === 'ready' && k === 'Enter') return 'start';
  if (['y', 'n', 'enter', '1', '2', '3'].includes(low)) return 'swallow';
  return 'pass';
}
