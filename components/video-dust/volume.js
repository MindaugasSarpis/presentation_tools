// The presenter's `+` / `-` level, kept in this browser (VideoPlayer.vue's session volume).
//
//   readStoredVolume(storage) → 0..1, or null when none is kept. The addon's key; when that key is absent, the key
//   the course decks' own player used (`video-player:volume`, before they took the addon's player), so a
//   browser that set its level there keeps it. A value is a level when it reads as a finite number in 0..1; any
//   other value is none (an invalid value under the addon's key is none too: the old key is read only in its absence).
//   storeVolume(v, storage): writes the addon's key only; the old key is left as it is.
//
// `storage` defaults to localStorage; one that throws (a private window, a locked-down venue browser) or is missing
// reads as nothing kept and takes no write.
export const VOLUME_KEY = 'slidev-addon-videos:volume';
export const OLD_VOLUME_KEY = 'video-player:volume';

const level = (raw) => {
  const v = parseFloat(raw);
  return Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;
};

export function readStoredVolume(storage) {
  try {
    const s = storage === undefined ? globalThis.localStorage : storage;
    if (!s) return null;
    const now = s.getItem(VOLUME_KEY);
    return level(now != null ? now : s.getItem(OLD_VOLUME_KEY));
  } catch { return null; }
}

export function storeVolume(v, storage) {
  try {
    const s = storage === undefined ? globalThis.localStorage : storage;
    s?.setItem(VOLUME_KEY, String(v));
  } catch { /* private mode */ }
}
