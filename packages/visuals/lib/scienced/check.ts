// Scienced's own publish checks on an explainer folder (explainer.json + scene.glb, and draft.json when it was
// compiled from a draft), run from a detached Scienced checkout. Copied there by check.sh; never part of Scienced.
// What it runs: the draft reader (when draft.json is given), explainerManifestSchema, inspectGlb,
// unresolvedExplainerReferences and the model-size limit, as scripts/publish-explainer.ts and the upload API do.
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { explainerManifestSchema, MAX_EXPLAINER_MODEL_BYTES } from "@scienced/core";
import { inspectGlb, unresolvedExplainerReferences } from "../src/explainers/studio/model";
import { readExplainerDraft } from "../src/explainers/studio/read-draft";

const [dir, draftPath] = process.argv.slice(2);
const folder = resolve(process.env.INIT_CWD ?? process.cwd(), dir!);
let ok = true;
const say = (s: string) => console.log(s);
if (draftPath) {
  const read = readExplainerDraft(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), draftPath), "utf8"));
  if (!read.ok) { ok = false; say(`draft: NOT OK\n${JSON.stringify((read as { issues?: unknown }).issues ?? read, null, 1)}`); }
  else say(`draft: ok (Scienced's draft reader)`);
}
const source = JSON.parse(readFileSync(resolve(folder, "explainer.json"), "utf8"));
const model = readFileSync(resolve(folder, String(source.scene?.model ?? "scene.glb").replace(/^\.\//, "")));
const parsed = explainerManifestSchema.safeParse({ ...source, scene: { ...source.scene, model: "/explainers/check.glb" } });
if (!parsed.success) { ok = false; say(`manifest: NOT OK\n${parsed.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n")}`); }
else {
  const m = parsed.data;
  say(`manifest: ok (format ${m.format}, "${m.title}", ${m.steps.length} steps, ${m.scene.toggle.length} toggled, ${m.sources.length} sources)`);
  const todo = m.steps.filter((s) => /TODO/.test(s.title + s.body)).map((s) => s.id);
  if (todo.length || /TODO/.test(m.title + m.summary)) { ok = false; say(`text: TODO left in ${todo.join(", ") || "title/summary"}`); } else say("text: no TODO");
  let glb;
  try { glb = inspectGlb(model); say(`glb: ok (inspectGlb)`); } catch (e) { ok = false; say(`glb: NOT OK: ${String(e)}`); }
  if (glb) {
    const problems = unresolvedExplainerReferences(m, glb);
    if (problems.length) { ok = false; say(`references: NOT OK\n- ${problems.join("\n- ")}`); } else say("references: ok (every toggle, camera, label and clip is in the model)");
  }
}
const mb = model.byteLength / 1024 / 1024;
if (model.byteLength > MAX_EXPLAINER_MODEL_BYTES) { ok = false; say(`size: NOT OK, ${mb.toFixed(2)} MB`); } else say(`size: ok, ${mb.toFixed(2)} MB (limit ${(MAX_EXPLAINER_MODEL_BYTES / 1024 / 1024).toFixed(0)} MB)`);
say(ok ? "ALL CHECKS PASS" : "CHECKS FAILED");
process.exit(ok ? 0 : 1);
