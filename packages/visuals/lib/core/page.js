// The page side of a scene core's capture (lib/core/shoot.mjs drives it with Playwright).
//
// It mounts the core as its Slidev wrapper does (outreach_talks components/<Name>Scene.vue): create it on the
// canvas in a box the size of the frame, restart(), setPaused(false). The core then runs its own loop on the
// page's clock (clock.mjs), which moves only by whole frames when the driver asks. Sound is off (the
// option every sounding core takes); no other option is passed, so the core draws its defaults.
const box = document.getElementById('box')
const canvas = document.getElementById('cv')
let core = null

window.H = {
  async mount({ module, entry, width, height, options = {} }) {
    box.style.width = width + 'px'
    box.style.height = height + 'px'
    const mod = await import(module)
    if (typeof mod[entry] !== 'function') throw new Error(`${module} exports no ${entry}`)
    core = mod[entry](canvas, box, { sound: false, onLost: () => { window.__lost = true }, ...options })
    core.restart()
    core.setPaused(false)
    const gl = canvas.getContext('webgl2')
    return { canvas: [canvas.width, canvas.height], frame: window.__coreClock.frame, attrs: gl?.getContextAttributes() || null }
  },
  // run up to frame n of the story (frames of 1/fps s since setPaused(false)); `timeLast` frames before it are
  // timed one by one, the GPU waited for after each (the probe), which does not change what is drawn
  run(n, timeLast = 0, grab = false) {
    const clock = window.__coreClock
    const left = n - clock.frame
    if (left < 0) throw new Error(`frame ${n} is behind the clock (${clock.frame})`)
    const timed = Math.min(timeLast, left)
    clock.tick(left - timed)
    const ms = timed ? clock.tick(timed, canvas.getContext('webgl2')) : []
    return {
      // the drawing buffer itself, read in the task that drew it (before the page composites it)
      png: grab ? canvas.toDataURL('image/png') : null,
      frame: clock.frame,
      time: typeof core.time === 'number' ? core.time : null,   // the core's own story time, where it says it
      lost: !!window.__lost,
      calls: clock.last,
      ms,
    }
  },
  stats() { return { max: window.__coreClock.max } },
  dispose() { core?.dispose(); core = null },
}
window.__coreReady = true
