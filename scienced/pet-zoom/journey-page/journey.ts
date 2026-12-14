// Scienced's explainer runtime as the site runs it, with the step under the caller's control:
// window.journey.go(id, immediate) moves to a step the way the reader's "next" does (the 1.4 s ease, the
// clips restarting). Copied into a detached Scienced checkout by ../journey.mjs; never part of Scienced.
// ?theme=light|dark&caption=1
import type { ExplainerManifest } from "@scienced/core";
import { createExplainerScene } from "~/components/explainers/scene-runtime";

declare global { interface Window { journey?: { ready: boolean; error?: string; go?: (id: string, immediate?: boolean) => void; bench?: (frames: number) => Promise<number[]> } } }
const params = new URLSearchParams(location.search);
document.documentElement.dataset.theme = params.get("theme") === "dark" ? "dark" : "light";

async function run() {
  const manifest = (await (await fetch("/__explainer/manifest.json")).json()) as ExplainerManifest;
  const scene = createExplainerScene({
    canvas: document.querySelector("canvas")!, labelLayer: document.querySelector<HTMLElement>(".labels")!,
    modelUrl: manifest.scene.model, toggle: manifest.scene.toggle, reducedMotion: false, interactive: false,
  });
  const caption = document.querySelector<HTMLElement>(".caption")!;
  const go = (id: string, immediate = false) => {
    const index = manifest.steps.findIndex((s) => s.id === id);
    if (index < 0) throw new Error(`No step "${id}"`);
    scene.setStep(manifest.steps[index]!, immediate);
    if (params.get("caption") === "1") {
      caption.hidden = false;
      caption.querySelector(".n")!.textContent = `${index + 1} / ${manifest.steps.length}`;
      caption.querySelector(".t")!.textContent = manifest.steps[index]!.title;
    }
  };
  go(params.get("step") ?? manifest.steps[0]!.id, true);
  await scene.ready;
  // Frame times that include the GPU's work: after each frame the stage draws, one pixel is read back,
  // which waits for the drawing to finish. (requestAnimationFrame alone only times the page's side.)
  const canvas = document.querySelector("canvas")!;
  const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGL2RenderingContext;
  const pixel = new Uint8Array(4);
  const bench = (frames: number) => new Promise<number[]>((done) => {
    const times: number[] = [];
    let last = 0;
    const tick = () => {
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const now = performance.now();
      if (last) times.push(now - last);
      last = now;
      if (times.length < frames) requestAnimationFrame(tick); else done(times);
    };
    requestAnimationFrame(tick);
  });
  window.journey = { ready: true, go, bench };
}
window.journey = { ready: false };
run().catch((e) => { window.journey = { ready: false, error: String(e) }; });
