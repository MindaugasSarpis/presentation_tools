// Scienced's explainer runtime as the site runs it (time running, labels on, the page's theme), on one step,
// for local stills, clips and frame times. Copied into a detached Scienced checkout by ../capture.mjs; never
// part of Scienced. ?step=<id>&theme=light|dark&motion=1|0
import type { ExplainerManifest } from "@scienced/core";
import { createExplainerScene } from "~/components/explainers/scene-runtime";

declare global { interface Window { live?: { ready: boolean; error?: string; frames: number[] } } }
const params = new URLSearchParams(location.search);
document.documentElement.dataset.theme = params.get("theme") === "dark" ? "dark" : "light";

async function run() {
  const manifest = (await (await fetch("/__explainer/manifest.json")).json()) as ExplainerManifest;
  const wanted = params.get("step");
  const step = wanted ? manifest.steps.find((s) => s.id === wanted) : manifest.steps[0];
  if (!step) throw new Error(`No step "${wanted}"`);
  const canvas = document.querySelector("canvas")!;
  const scene = createExplainerScene({
    canvas, labelLayer: document.querySelector<HTMLElement>(".labels")!,
    modelUrl: manifest.scene.model, toggle: manifest.scene.toggle,
    reducedMotion: params.get("motion") === "0", interactive: false,
  });
  scene.setStep(step, true);
  await scene.ready;
  const frames: number[] = [];
  let last = performance.now();
  const tick = (t: number) => { frames.push(t - last); last = t; if (frames.length > 2000) frames.shift(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  window.live = { ready: true, frames };
}
window.live = { ready: false, frames: [] };
run().catch((e) => { window.live = { ready: false, error: String(e), frames: [] }; });
