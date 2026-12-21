// `slidev export --range 3-5` on a deck with `routerMode: hash`: the export
// loads `…/?print=true&range=3-5#print`, but Slidev reads the range once, from
// the route's own query (after the #), which is empty, so every slide was
// printed (and the stage's thirty print pages outran the browser). Once the
// router is ready, set the print range from the address.
import { useNav, configs } from '@slidev/client'
import { installMasterSound } from '../stage/master-sound.js'
import { installSoundStatus, refreshSoundStatus } from '../stage/sound-status.js'
import { installClipKeys } from '../stage/clip-keys.js'
import { installModes, probePlates } from '../stage/modes.js'
import { platesDir, plateRelease } from '../stage/fallback.js'
import { stageOverrides } from '../stage/diagnose.js'
import { rangeList } from '../stage/stills.js'

export default function setup({ app, router }: { app: any, router: any }) {
  if (typeof location === 'undefined') return
  // the master sound keys and badge, in every window of every deck with this addon (`stage.sound.labels` words the badge)
  const sound = (configs as any)?.stage?.sound
  const labels = sound && typeof sound === 'object' ? sound.labels : undefined
  installMasterSound({ labels })
  // the music's state: a line in the presenter's window, "click once to enable sound" in the audience's while a play is
  // refused, and what plays moved to the new output when the outputs change (stage/sound-status.js)
  // the words: the deck's labels, else its language's (`stage.sound.lang`, `stage.check.lang`, `stage.lang`, `lang`)
  const st = (configs as any)?.stage || {}
  installSoundStatus({
    labels,
    lang: (sound && typeof sound === 'object' && sound.lang) || st.check?.lang || st.lang || (configs as any)?.lang,
    isPresenter: () => /^\/presenter(\/|$)/.test(router.currentRoute.value?.path || ''),
    isPrint: () => new URLSearchParams(location.search).has('print') || /^\/(print|export)(\/|$)/.test(router.currentRoute.value?.path || ''),
  })
  // V shows a clip's control bar on demand, [ and ] seek 5 s (stage/clip-keys.js), in every window
  installClipKeys({ isPresenter: () => /^\/presenter(\/|$)/.test(router.currentRoute.value?.path || '') })
  // the modes (R recorded and back, L live; the mode on html[data-stage-mode]; a badge, and a corner label in the
  // presenter window), in every window: installed here, not by the stage, which draws no world in the presenter's.
  // R in a deck with no plates at all does not switch (stage/modes.js probePlates)
  const cfg = (configs as any)?.stage || {}
  const base = ((import.meta as any).env?.BASE_URL || '/').replace(/\/?$/, '/')
  let total = 0
  const modes = installModes({
    labels,
    isPresenter: () => /^\/presenter(\/|$)/.test(router.currentRoute.value?.path || ''),
    hasPlates: () => {
      const dir = stageOverrides(location).plates === false ? '' : platesDir(cfg.plates)
      return probePlates({ dir, total, base, remote: plateRelease(cfg.platesRelease, (configs as any)?.videos, (import.meta as any).env) })
    },
  })
  router.isReady().then(() => app.runWithContext(() => { try { total = useNav().total.value || 0 } catch { /* the probe tries the first slides */ } modes.refresh?.() }))
  router.afterEach(() => { modes.refresh?.(); refreshSoundStatus() })
  const range = new URLSearchParams(location.search).get('range')
  if (!range) return
  router.isReady().then(() => app.runWithContext(() => {
    const nav = useNav()
    if (!nav?.printRange || router.currentRoute.value.query?.range) return
    const pages = rangeList(range, nav.slides.value.length)
    if (pages.length) nav.printRange.value = pages
  }))
}
