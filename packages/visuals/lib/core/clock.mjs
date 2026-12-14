// The page's clock for a scene core's capture (lib/core/shoot.mjs installs it with page.addInitScript, before
// any of the page's code runs). Playwright sends the function's source to the page, so it must stay
// self-contained: no imports, no names from this module.
//
// What it does, as the stage's slidev-stage-shots does for a deck:
//   - Math.random is seeded (mulberry32), so a core that draws from it (cloud-chamber, spectral-xray,
//     timepix) tells the same story on every run; three's object ids draw from it too, in the same order;
//   - performance.now, Date.now and every requestAnimationFrame timestamp read one clock that moves only
//     when the harness says so, by whole frames of 1/fps s. A core owns its rAF loop (the core contract,
//     outreach_talks components/scenes/README.md); here its callbacks wait in a queue, and tick(n) runs n
//     frames of it back to back, as fast as the GPU draws them. Each core's own frame-rate guard sees
//     exactly fps frames a second (bragg-peak's reads Date.now), so none lowers its pixel ratio;
//   - WebGL2 draw calls are counted per frame (the budget's drawCalls and instances).
// A frame's picture therefore depends on the frame's number alone, never on how long the machine took.
export function installClock({ seed = 1, fps = 60, epoch = 1798761600000 } = {}) {
  let s = (seed >>> 0) || 1;
  Math.random = () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const realNow = performance.now.bind(performance);
  let frame = 0, now = 0, nextId = 1;
  const queue = new Map();
  performance.now = () => now;
  Date.now = () => epoch + Math.floor(now);
  window.requestAnimationFrame = (cb) => { const id = nextId++; queue.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => { queue.delete(id); };

  // draw calls of the frame being run, and of the last whole one
  const count = { draws: 0, instances: 0 }, last = { draws: 0, instances: 0 }, max = { draws: 0, instances: 0 };
  const P = window.WebGL2RenderingContext?.prototype;
  if (P) {
    const wrap = (name, inst) => {
      const f = P[name];
      if (typeof f !== 'function') return;
      P[name] = function (...a) { count.draws++; count.instances += inst ? a[inst] : 1; return f.apply(this, a); };
    };
    wrap('drawArrays', 0); wrap('drawElements', 0); wrap('drawRangeElements', 0);
    wrap('drawArraysInstanced', 3); wrap('drawElementsInstanced', 4);
  }

  // wait for the GPU: Chromium's finish() only flushes, so read one pixel of the drawing buffer, with the read
  // binding put back as it was (three caches its bindings)
  const px = new Uint8Array(4);
  const sync = (gl) => {
    const read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
    if (read) gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    if (pack) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (read) gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
    if (pack) gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
  };

  window.__coreClock = {
    fps, realNow,
    get frame() { return frame; },
    get now() { return now; },
    get last() { return { ...last }; },
    get max() { return { ...max }; },
    // run n frames; with `timed` (a WebGL context), wait for the GPU after each and return each frame's wall time in ms
    tick(n = 1, timed = null) {
      const ms = [];
      for (let i = 0; i < n; i++) {
        const t0 = timed ? realNow() : 0;
        frame++;
        now = (frame * 1000) / fps;           // from the frame's number, never summed: no drift
        count.draws = 0; count.instances = 0;
        const cbs = [...queue.values()];
        queue.clear();
        for (const cb of cbs) cb(now);
        last.draws = count.draws; last.instances = count.instances;
        max.draws = Math.max(max.draws, last.draws); max.instances = Math.max(max.instances, last.instances);
        if (timed) { sync(timed); ms.push(realNow() - t0); }
      }
      return ms;
    },
  };
}
