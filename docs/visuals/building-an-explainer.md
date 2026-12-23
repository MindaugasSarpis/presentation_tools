# How to build a Scienced explainer

This guide holds what the eight explainer builds of 23 December 2026 taught (two-body decays, a cloud
chamber, colour X-ray imaging, the Dalitz plot, how the Web works, the LHC dipole, LHCb's trigger and one
more). It gives the steps in the order a builder needs them, the budgets the units reached, the rules for
sources, and the faults the units' CHANGELOGs record. The engine side is in the package README ("The Scienced
target", "The gate") and in `docs/visuals/scienced-export.md`.

**Where the units live.** The library (`packages/visuals`) keeps the code that builds an explainer: the
engine's Scienced target, `lib/scienced/` (`gltf.mjs`, `shapes.mjs`, the shared drawing helpers `kit.mjs`,
the capture and the journey tools, the template) and the verbs. The explainers are results and live in a
repository of units of their own, which depends on `slidev-addon-visuals` (a pin to a commit, or a local
path) and runs `visuals --root .` (its `pnpm visuals …`). A unit imports the code as
`slidev-addon-visuals/lib/scienced/shapes.mjs` and its bake runs `{visuals}/lib/engine/targets/scienced.mjs`.

The short form, in the explainers repository:

```sh
pnpm visuals explainer new my-topic            # scene.yaml, world.mjs, facts.md, CHANGELOG.md, test/my-topic.test.mjs
pnpm visuals explainer pin my-topic            # build; the build's sha256 and size into scene.yaml
pnpm visuals explainer gate my-topic           # every check, one line a fault (--no-render: no goldens)
pnpm visuals explainer publish my-topic --visibility private   # a dry run; --send on the owner's word
```

## The steps, in order

Research and `facts.md` (with the sources) → the story → `visuals explainer new ID` → `scene.yaml` →
`world.mjs` and the unit's `lib/` → cameras for 16:10 and a portrait phone (390×844) → labels → the text
and a second reader → build twice and pin → goldens → phone bench → `visuals explainer gate ID` → a
preview for the owner → `visuals explainer publish ID` (a dry run; `--send` on the owner's word). The
sections below follow this order.

## 1. Research and facts.md first

Write `facts.md` before the steps' text, and write the text from it. Search the repository's facts bank
first, if there is one, and confirm each entry used again: the cloud chamber unit took four entries from it
and checked each.

What `facts.md` holds in every unit that passed review:

- a header: the date the sources were read, how (PDF, landing page, saved copy), and that quotes are
  verbatim, with the original spelling;
- a list of sources with short keys and URLs, then one section per step (by preset id) with each claim,
  its source key, the page or section, and the quote;
- for computed numbers: the formula, its source (for instance the PDG review's equation number) and the
  module that computes it;
- **What the model does not claim**: things a reader could infer from the picture that no source backs
  (droplet sizes, track widths, a pattern of full and empty bunch slots);
- **The model's own choices**: free parameters, seeds, example events, colours, layouts, what is drawn to
  scale and must stay so, and what is schematic;
- conflicts between sources and which value the text uses (4 or 5 TB/s, 68 or 73 %; a summary line
  against a fit value), with the reason;
- corrections to common claims found on the way (a year off by one, a density ratio off by a factor of
  seventeen), and corrections for the facts bank, listed for whoever keeps it, not made from the unit;
- a section for what was left out of the text for want of a source.

A long fact check can go in `research.md` (sources table, quotes, disagreements) with `facts.md` as the
per-step index into it, as the dipole and trigger units do.

## 2. Sources

- Every number in a body, fact or label is either quoted in `facts.md` or computed by the unit's code and
  said to be. A number that is neither is removed.
- Prefer primary sources: papers (arXiv, DOI), the PDG tables, standards (RFCs), the instrument's design
  report, a lab's own manual. Press pages are fine for dates and wording, not for physics values.
- Copy tables digit for digit into a module (`lib/pdg2026.mjs`) and say so; note unit conversions.
- Say whether a figure is a design value or a measured one, and for which year.
- A measurement the unit makes itself (a ping time, a fetch time) goes in `facts.md` with the commands, the
  date and the numbers, and without private details such as the network provider.
- Data read from saved web pages is pinned by sha256 (`bake/nist.py` → `data/nist-xcom.csv`).
- `scienced.sources` lists only pages that exist at that exact https address. An empty list is better than
  a guessed link.
- A second reader who has not seen the text checks every figure and the physics. Every unit had findings
  (a force's direction, a design figure stated as measured, an ambiguous definition); record each answer
  in `facts.md`.

## 3. The story

- The first step says what the thing is and what the reader sees; the last lands the point. Each step in
  between makes one idea visible. The units have 13 to 15 steps (Scienced allows 40).
- Start from something familiar where it helps (two carts pushed apart before a decay; an ordinary X-ray
  shadow before colour imaging).
- When a published explainer already covers part of the subject, refer to it and do not repeat it.
- An example event that is not recorded data is said to be the model's, with its parameters in `facts.md`.
- Send the owner the list of steps before any reorder, cut or addition, not after.

## 4. scene.yaml

`visuals explainer new ID [--root DIR]` writes `scene.yaml`, a `world.mjs` on the shared module
`lib/scienced/kit.mjs`, `facts.md`, `CHANGELOG.md` and a test. Units may live outside the package
(`--root DIR` or `SLIDEV_VISUALS_ROOT`).

- The header comment says what the unit is, the layout (`scienced.layout: bare`: the draft, then
  `world.mjs`, then a step a preset), the frames and their units (metres, millimetres in a scaled node),
  and where the facts are.
- `scienced.ground: none` and `scienced.stage: { background: "#050507", fog: false }`: isolated objects on
  the model's own black, no room, floor or scenery.
- The bare layout needs one `form: solid` draft part (a bench, a beam pipe, a couch); everything else is a
  `form: gltf-builder` part.
- `scienced.words: [40, 110]` sets the words a step's body may have.
- `toggle` lists every part a step shows or hides: at most 32, so group pieces that appear together.
- A step: `camera`, `text: { title, body, facts, labels }`, `show`, `play`, and a `note` for the builder.
  At most 4 facts and 8 labels.
- `budget`: the numbers the build may reach, with a `notes` line that records each build's measured size.
- An unpublished unit has `scienced.published: []`, no `scienced.url`, and a `scienced.status` that says so.

## 5. world.mjs and lib/

- Keep the physics apart from the drawing: formulas in one module (`lib/kinematics.mjs`, `lib/kin.mjs`),
  the model's choices (momenta, seeds, samples) in another, `world.mjs` only draws.
- Everything seeded; two builds must give the same bytes.
- Expensive inputs (a mesh fitted in Blender, attenuation maps, a font atlas) are baked once by a script in
  `bake/` and the outputs committed, so the build reads no external file.
- A unit made from a talk's scene core takes its geometry and leaves the core unchanged.

## 6. Cameras: 16:10 and a portrait phone

Scienced's viewer fits the authored 16:10 frame to the screen's width. On a 390×844 phone the frame is
390 px wide and the step's text sits over its lower part.

- Fill the frame's width: in the first builds the wide steps were drawn small on a phone; cameras moved
  1.1 to 1.7 times nearer.
- Keep the picture above the middle of the frame, and below the viewer's header at 1600×1000.
- Check that nothing touches the frame's edge at 1600×1000 either. Look straight on at plots.
- A flat diagram can be drawn on a board of 390 × 243.75 units, a unit a phone pixel, with the camera
  straight on and filling the board; labels then fit by construction.

## 7. Labels

- A label is a chip that grows to the right of its anchor, at one size in pixels on every screen, in
  capitals at about 11.5 px a letter. At 390 px a label of 36 letters does not fit.
- Give every label room to its right at 390 px, with some to spare. Keep labels to one to three words.
- When a label cannot stand on the thing it names, draw a leader line in the model from the thing to the
  label's anchor.
- Five labels in a step crowd the phone frame; fewer is better.
- Labels and fact labels are shown in capitals, so: names instead of symbols ("Kaon", "Muon +"), no Greek
  letters or case-sensitive units ("9 millimetres", not "9 mm"); units go in the fact's value. Symbols stay
  in titles, bodies and fact values.
- A test checks every label for these rules.

## 8. Text

Scienced's writing rules (the authoring guide, "Writing"):

- 40–110 words a step in one or two short paragraphs.
- Plain declarative sentences in the present tense. Name the mechanism and give the cause.
- Real quantities with units where they help; honest approximations ("about", "≈").
- No hype, exclamation marks, emoji, rhetorical questions, "you", or headings and lists in a body.
- The narration matches the scene: nothing the model does not show, parts named as the labels name them.
- No credits step. Credits and licences go in `scene.yaml` and `facts.md`.

The units add: British spelling; say what is drawn to scale and what is not; one term for one thing
throughout ("decays into two", not two verbs for it).

## 9. Build and pin

```sh
visuals explainer pin ID                     # build; its sha256 and size into scene.yaml visual.build.outputs; compile
visuals check ID                             # two builds, the same bytes, and the pins
visuals export scienced ID --out /tmp --check   # the folder (explainer.json, scene.glb) for the tools below
```

- Two builds must give the same bytes; `explainer gate` builds twice.
- `explainer pin` refuses a file name already pinned to other bytes: a new version first (scene.yaml
  `version` and a CHANGELOG section).
- The unit's test builds against the pins, recomputes the text's numbers by other formulas (p* three ways,
  invariant mass after 500 random boosts to 1e-9) and compares every number in the text with the computed
  one. It can also measure the built model (an impact-parameter bar meets its track at a right angle).
- Any change to the built bytes is a new version with a CHANGELOG entry, even when the picture is the
  same (the Dalitz unit's merged meshes were 1.1.2).

## 10. Goldens

Five or six steps per unit, the ones that show the most different pieces, taken on the GPU. The gate's
tolerance is a mean |Δluma| of 3 and 2 % of pixels. A golden of a published figure with a white background
trips the glare lint; keep the figure as published and allow the warning in `lint.allow` with a `why`.

## 11. Phone bench

`DIR` is a built folder (`visuals export scienced ID --out /tmp`); the tools are the package's
(`node_modules/slidev-addon-visuals/lib/scienced/journey.mjs` in the explainers repository).

```sh
render-slot --alone node lib/scienced/journey.mjs DIR --mode bench --gl swiftshader --size 390x844 --out OUT
render-slot node lib/scienced/journey.mjs DIR --mode stills --theme dark --size 390x844 --out OUT
render-slot node lib/scienced/journey.mjs DIR --mode clip --out OUT
```

- Run the bench with `--alone`. A run beside other jobs gave the Dalitz unit slower numbers that a run alone
  did not repeat.
- SwiftShader draws on the CPU: the numbers rank the steps and catch regressions; they do not predict a
  phone's GPU.
- Take stills at 1600×1000 dark, 390×844 dark and 390×844 light. Check the model on the cream page too: the
  iOS app up to 1.0.1 does not read the model's backdrop.
- The stills tool draws labels at 16 px in a fallback font; the viewer draws them at 12 px. Place labels so
  that they fit at both sizes.

## Budgets

| | Scienced's limit | what the eight units reached |
|---|---|---|
| model size | about 1.5 MB (the explainers' rule) | 0.67–1.19 MB |
| steps | 40 | 13–15 |
| words a step | 40–110 (guide) | 40–110 (one unit 40–115) |
| facts / labels a step | 4 / 8 | |
| toggled parts | 32 | 16–30 |
| triangles, all shown | | 49 000–295 000 |
| triangles, one step | | up to 97 000 |
| nodes | | 178–584 |
| textures | | 0–55 |

Frame times on the phone proxy (SwiftShader, 390×844, run alone), median by step and the worst p95, as the
CHANGELOGs give them:

| unit | median by step | p95, worst step |
|---|---|---|
| two-body decay | 1.7–15 ms | 19.6 ms |
| LHCb trigger | 3.6–16.9 ms | 20.3 ms |
| LHC dipole | 2.9–36 ms | 40 ms |
| Dalitz plot, 1.1.2 | 8.6–9.7 ms on the three busiest (36–49 before the merge) | 14.5 ms |
| colour X-ray | 2–4 ms (diagrams), 35–41 ms (glass hand) | |

No unit has a gated frame-time limit yet. The builds treated a step at 100 ms or more as one to rework and
brought the busiest steps to about 40 ms or less.

## Common faults

- **Labels cut off on a phone**, near the right edge or longer than 390 px allows. Fix with shorter labels,
  cameras that leave room on the right, and plots placed left of centre.
- **Pictures under the text.** The step's text covers the lower half of the frame on a phone. Keep what
  matters above the middle. (Scienced's `explainers.css` caps a directed step's text at 34svh instead of the
  intended 14svh, because two rules of equal specificity come in the wrong order; with the 14svh cap most
  pictures clear it.)
- **Labels in capitals**: symbols, Greek letters and units that change meaning in capitals ("mm", "MeV").
- **Lines under a pixel wide** on the phone (tracks, plane edges, a spring, a cloud of 240 directions):
  draw them thicker.
- **Lettering.** The build reads no font file: numerals as single strokes (`lib/strokefont.mjs`), or a font
  baked once into an atlas with its licence committed beside it (Noto Sans Mono, SIL OFL 1.1).
- **Figure and mesh licences.** Use figures and meshes whose licence allows reuse (CC BY 4.0 figures from
  the arXiv source, CC0 meshes, CC BY 4.0 CT segmentations with the author credited) and record the
  licence in `facts.md` and the spec's `credit`.
- **Instancing costs the software renderer.** Thousands of instanced dots or filaments took 37–108 ms a
  frame; merged into one mesh, the same pixels took 9–32 ms. Merging makes the file larger (0.75 to
  1.19 MB for the Dalitz unit).
- **Tone map.** The viewer's tone map crushed dark faces and clipped light ones on the dipole's cut; unlit
  faces in fixed tones fixed it.
- **Grain clouds** are not drawn by the released iPhone app; use plain meshes.
- **Version not bumped** when bytes changed, or the pins not renewed.
- **The preview page** lays a step's facts in one row that does not wrap, so the text is taller there than
  in the app; judge the layout in the app's viewer.

## 12. The gate

```sh
visuals explainer gate ID [--root DIR] [--no-render]
```

One line per fault, and one line when there is none. In order: the manifest; `facts.md`, a CHANGELOG
section for the version and a test; the build twice, equal to its pins; the size (1.5 MB); Scienced's
publish checks (`lib/scienced/check.sh`: manifest schema, `inspectGlb`, references, TODO left in the text);
the spec gate (schema, compile, budget, golden, lint); the unit's test. Skipped checks, lint warnings and
the count of review reasons are notes; `--long` lists the reasons. The frame probe is skipped for a
Scienced-only spec, so a first gate always asks for review. `gate.json` is committed with the change it
judged; after the review, `visuals gate ID --reviewed --by <role> --why <text>` records it.

## 13–14. Preview and publish

A unit is "built, not published" until the owner has seen a preview; the CHANGELOG says so and lists what
is open (a caption that covers part of the frame, a figure with no source yet).

```sh
visuals explainer publish ID --visibility private|public          # dry run
visuals explainer publish ID --visibility private|public --send   # on the owner's word only
```

- It builds the unit (or takes `--build DIR`) and refuses bytes that are not the pins, a model already
  published (`--again` to send it once more), a missing or unknown visibility, and the template's text.
- The share picture is the unit's `share.jpg` (a 1200×630 JPEG; `--share FILE` for another).
- The token is read from `~/.config/scienced/token` when sending and never printed. A 429 waits
  (`Retry-After`, else 65 s) and tries once more.
- For a public explainer it then reads the page and compares the served model with the pin. It prints the
  `scienced.published` entry to add to scene.yaml (with `scienced.url`); add a CHANGELOG entry too.

Publishing, the library merge and the tag need the owner's go-ahead.
