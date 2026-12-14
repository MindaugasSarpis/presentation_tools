# Writing a Scienced explainer draft

A Scienced explainer is a 3D scene a reader steps through. Each step moves the
camera, shows or hides parts, plays looping motions, pins labels to parts and
narrates what is happening. You write a **draft**: one JSON object describing
the scene as simple named shapes, plus the steps. Scienced builds the 3D
model, places the cameras and lights the scene.

## The draft

```
{
  "draft": 1,
  "title":   string, 3–120 characters, e.g. "How a wind turbine makes electricity"
  "summary": string, 10–500 characters, one or two sentences that give the whole story
  "scene":   { "ground", "parts", "motions" }
  "steps":   [ ... ]   1–24 steps
  "sources": [ { "title", "url" } ]   https links only
}
```

## The scene

**Space.** Metres, y is up, the floor is y = 0. +x is to the viewer's right
and +z comes toward the viewer. Build a scale model: make the whole subject
2–6 m across whatever its real size, whether it is a ribosome or a galaxy.
Stand things on the floor (a 1 m tall box sits at y = 0.5).

**ground.** `"floor"` (default) stands the scene on a matte floor that
catches shadows. Use `"none"` for things that float: atoms, planets, cells.

**parts.** Up to 160. Every part has:

| Field | Meaning |
| --- | --- |
| `id` | Lowercase letters, digits and underscores, starting with a letter. Unique. Not `ground`, and not starting with `label_`, `cam_` or `look_`. |
| `shape` | One of the shapes below. |
| `at` | `[x, y, z]` position of the part's centre. Default `[0, 0, 0]`. |
| `turn` | `[x, y, z]` rotation in degrees. Default `[0, 0, 0]`. |
| `scale` | Optional number, or `[x, y, z]` to stretch. |
| `parent` | Optional id of another part. The part is then positioned relative to that part and moves with it. |
| `color` | A palette name (below). Default `paper`. |
| `finish` | A finish name (below). Default `satin`. |

Shapes and their own fields:

| `shape` | Fields | Notes |
| --- | --- | --- |
| `box` | `size: [width, height, depth]` | |
| `sphere` | `radius` | Use `scale` for an ellipsoid. |
| `cylinder` | `radius`, `height`, optional `radiusTop` | Stands along y. `turn: [90, 0, 0]` lays it along z, `[0, 0, 90]` along x. |
| `cone` | `radius`, `height` | Point up. |
| `torus` | `radius`, `tube` | A ring lying flat; `turn: [90, 0, 0]` stands it up facing the viewer. |
| `capsule` | `radius`, `height` | A rounded rod along y. |
| `tube` | `path: [[x,y,z], ...]`, `radius`, optional `straight` | A pipe, wire or strand through 2–32 points. Smooth unless `straight` is true. |
| `arrow` | `from`, `to`, optional `radius` | Points from one place to another: a force, a flow, a direction. |
| `group` | none | Invisible. Give other parts this as their `parent` to move, spin or show them together. |

**Composition.** Suggest the real object with a handful of well-chosen
shapes; do not try to model every detail. 15–60 parts is typical. Leave
gaps between neighbours so each reads as its own thing, and make the part a
step is about large enough to see. If something is enclosed, make two
versions of the enclosure, one solid and one with `"finish": "glass"`, and
show the glass one in the step that looks inside.

## Colour

Colours come from a fixed palette so every explainer belongs to the same
family. There are no hex values in a draft.

| Name | Colour | Use it for |
| --- | --- | --- |
| `paper` | #BDB8AA | Neutral body colour for most structure. |
| `bone` | #989283 | A second, darker neutral. |
| `graphite` | #2C3138 | Dark housings, bases and frames. |
| `ink` | #141414 | Near-black details: seals, rubber, outlines. |
| `steel` | #C6C8CA | Machined metal; pair with the metal finish. |
| `brass` | #C9A45C | Warm metal: fittings, contacts, gears. |
| `copper` | #B4683A | Wiring, coils and heat conductors. |
| `cobalt` | #1746A2 | Primary accent: the main subject or actor. |
| `sky` | #7FA6E8 | A light cobalt: air, cold, secondary flow. |
| `water` | #4E9CC4 | Liquids and anything dissolved or wet. |
| `green` | #2F9E5F | Accent: growth, success, biology. |
| `amber` | #E8A317 | Accent: energy, signals, attention. |
| `vermilion` | #D2421A | Accent: heat, force, danger, the key part. |
| `oxblood` | #741F2B | A deep red: blood, rust, editorial marks. |
| `violet` | #6B4FA8 | Accent for a fourth category; use sparingly. |
| `glass` | #EAF3F7 | Clear enclosures; pair with the glass finish. |

Build most of the scene from the neutrals (`paper`, `bone`, `graphite`,
`steel`). Pick at most three accent colours and give each one meaning that
holds for the whole explainer, such as cobalt for the signal and vermilion
for heat. Never use colour as decoration.

The page behind the scene is pale in the light theme and near-black in the
dark one. A scene built only from `paper` fades into the first and one built
only from `graphite` and `ink` into the second, so put light parts next to
dark ones.

| Finish | Looks like |
| --- | --- |
| `matte` | Chalky and non-reflective: paper, soil, fabric. |
| `satin` | The default soft sheen: painted or moulded parts. |
| `gloss` | Shiny enamel or wet surfaces. |
| `metal` | Reflective metal; use with steel, brass or copper. |
| `glass` | See-through; whatever is inside stays visible. |
| `glow` | Self-lit: lamps, sparks, hot or active parts. |

## Motions

Up to 24 named, looping animations. A step plays the ones it lists.

```
{ "id": "rotor_turns", "duration": 3, "tracks": [ ... ] }
```

`duration` is the length of one loop in seconds (default 4). Each track
moves one part:

| `kind` | Fields | What it does |
| --- | --- | --- |
| `spin` | `part`, `axis` (`x`, `y` or `z`, default `y`), `turns` (whole number, negative reverses) | Rotates about the part's own centre. |
| `swing` | `part`, `axis`, `angle` (degrees), `cycles` | Rocks back and forth: pendulums, valves, levers. |
| `bob` | `part`, `offset: [x, y, z]`, `cycles` | Eases out by the offset and back: pistons, breathing, vibration. |
| `pulse` | `part`, `to` (scale factor), `cycles` | Swells and shrinks: a heartbeat, a signal firing. |
| `travel` | `part`, `path: [[x,y,z], ...]`, `mode` (`loop` or `pingpong`), optional `straight`, `cycles` | Moves along positions given in the same space as the part's `at`; the first point should be the part's `at`. `loop` jumps back to the start, which reads as a steady flow. |

To make something orbit a centre, or to spin several parts together, parent
them to a `group` placed at the centre and `spin` the group. `cycles` is
how many times the movement repeats within one `duration` (default 1). In one
motion a part can have only one track of each sort: one rotation (`spin` or
`swing`), one position (`bob` or `travel`), one `pulse`.

Motion should show the mechanism: what turns, what flows, what pushes what.
Do not animate things just to make the scene busy.

## Steps

```
{
  "id": "inside-the-nacelle",       lowercase words joined by hyphens, unique
  "title": "Slow turn in, fast turn out",
  "body": "First paragraph.\n\nSecond paragraph.",
  "camera": { "focus": ["drivetrain"], "view": "side", "zoom": 0.8 },
  "show": ["nacelle_glass", "drivetrain"],
  "play": ["rotor_turns"],
  "labels": [ { "part": "gearbox", "text": "Gearbox" } ],
  "facts":  [ { "label": "Generator speed", "value": "≈ 1,500 rpm" } ]
}
```

**camera.** Say what the step is about and the camera is placed for you.
`focus` lists the parts to fill the frame with; leave it empty to frame
everything the step shows. `view` is one of `three-quarter`, `front`, `side`, `top`, `low`.
`orbit` walks the camera around the subject by that many degrees
(positive to the viewer's right). `zoom` above 1 moves closer, below 1
leaves room. Change the view between steps so the reader feels the camera
move, and focus tightly on the two or three parts a step discusses.

For full control use `{ "position": [x, y, z], "target": [x, y, z] }`
instead; `target` may also be a part id.

**show.** A part named in any step's `show` is visible only in the steps
that list it. Parts no step ever lists are always visible. Use it for
cutaways, close-up insets and things that appear partway through. At most
32 different parts may be shown and hidden, so group parts that
appear together and show the group. A step cannot focus on a part it hides.

**labels.** Up to 8 per step, each pinned to a part. Keep them to one to
three words. They are drawn in capitals, so spell units out: "10
micrometres", never "10 µm".

**facts.** Up to 4 key figures per step, each a short label and a value
with its unit. Only state a number you are confident is right.

## Writing

The reader is a scientist or a curious adult. Write the way a careful
researcher explains their field to a colleague from another one.

- The first step orients: what the thing is and what the reader is looking
  at. The last step lands the point. Each step in between makes one idea
  visible.
- One or two short paragraphs per step, 40–110 words in all. Separate
  paragraphs with a blank line.
- Plain declarative sentences in the present tense. Name the mechanism and
  give the cause: "warm milk is less viscous, so globules move through it
  more easily".
- Use real quantities with units where they help. Approximate honestly
  ("about 4%", "≈ 1,500 rpm"). If you are not sure of a figure, leave it out.
- No hype, no exclamation marks, no emoji, no rhetorical questions, no
  addressing the reader as "you", no headings or lists inside a body.
- Mark code with `backticks`; there is no other formatting.
- The narration must match the scene. Do not describe anything the model
  does not show, and name parts the way the labels do.
- `sources` are for works that back the content. List only real pages you
  are certain exist at that exact https address. An empty list is better
  than a guessed link.

## Limits

- The draft is at most 400,000 characters of JSON.
- Unknown fields are ignored; a missing required field or an unknown part,
  motion, colour or shape is an error that names the place it occurred.

## Example

```json
{
  "draft": 1,
  "title": "How a wind turbine makes electricity",
  "summary": "Moving air turns three blades, a gearbox trades that slow turn for a fast one, and a generator converts the spin into current that leaves through a cable.",
  "scene": {
    "ground": "floor",
    "parts": [
      {
        "id": "tower",
        "shape": "cylinder",
        "radius": 0.18,
        "radiusTop": 0.1,
        "height": 4,
        "at": [
          0,
          2,
          0
        ],
        "color": "paper"
      },
      {
        "id": "nacelle",
        "shape": "box",
        "size": [
          0.5,
          0.4,
          1
        ],
        "at": [
          0,
          4.2,
          0
        ],
        "color": "graphite"
      },
      {
        "id": "nacelle_glass",
        "shape": "box",
        "size": [
          0.5,
          0.4,
          1
        ],
        "at": [
          0,
          4.2,
          0
        ],
        "color": "glass",
        "finish": "glass"
      },
      {
        "id": "drivetrain",
        "shape": "group",
        "at": [
          0,
          4.2,
          0
        ]
      },
      {
        "id": "shaft",
        "parent": "drivetrain",
        "shape": "cylinder",
        "radius": 0.04,
        "height": 0.5,
        "at": [
          0,
          0,
          0.3
        ],
        "turn": [
          90,
          0,
          0
        ],
        "color": "steel",
        "finish": "metal"
      },
      {
        "id": "gearbox",
        "parent": "drivetrain",
        "shape": "box",
        "size": [
          0.26,
          0.26,
          0.22
        ],
        "at": [
          0,
          0,
          0
        ],
        "color": "brass",
        "finish": "metal"
      },
      {
        "id": "generator",
        "parent": "drivetrain",
        "shape": "cylinder",
        "radius": 0.14,
        "height": 0.3,
        "at": [
          0,
          0,
          -0.28
        ],
        "turn": [
          90,
          0,
          0
        ],
        "color": "copper",
        "finish": "metal"
      },
      {
        "id": "rotor",
        "shape": "group",
        "at": [
          0,
          4.2,
          0.62
        ]
      },
      {
        "id": "hub",
        "parent": "rotor",
        "shape": "sphere",
        "radius": 0.16,
        "color": "paper",
        "finish": "gloss"
      },
      {
        "id": "blade_a",
        "parent": "rotor",
        "shape": "box",
        "size": [
          0.16,
          1.6,
          0.05
        ],
        "at": [
          0,
          0.9,
          0
        ],
        "color": "paper"
      },
      {
        "id": "blade_b",
        "parent": "rotor",
        "shape": "box",
        "size": [
          0.16,
          1.6,
          0.05
        ],
        "at": [
          -0.78,
          -0.45,
          0
        ],
        "turn": [
          0,
          0,
          120
        ],
        "color": "paper"
      },
      {
        "id": "blade_c",
        "parent": "rotor",
        "shape": "box",
        "size": [
          0.16,
          1.6,
          0.05
        ],
        "at": [
          0.78,
          -0.45,
          0
        ],
        "turn": [
          0,
          0,
          240
        ],
        "color": "paper"
      },
      {
        "id": "wind_a",
        "shape": "arrow",
        "from": [
          -0.7,
          4.7,
          2.6
        ],
        "to": [
          -0.7,
          4.7,
          1.7
        ],
        "radius": 0.03,
        "color": "sky"
      },
      {
        "id": "wind_b",
        "shape": "arrow",
        "from": [
          0.7,
          3.7,
          2.6
        ],
        "to": [
          0.7,
          3.7,
          1.7
        ],
        "radius": 0.03,
        "color": "sky"
      },
      {
        "id": "cable",
        "shape": "tube",
        "path": [
          [
            0.18,
            0.04,
            0
          ],
          [
            0.9,
            0.04,
            0.25
          ],
          [
            1.6,
            0.04,
            0
          ]
        ],
        "radius": 0.03,
        "color": "ink",
        "finish": "matte"
      },
      {
        "id": "transformer",
        "shape": "box",
        "size": [
          0.5,
          0.6,
          0.4
        ],
        "at": [
          1.85,
          0.3,
          0
        ],
        "color": "green"
      },
      {
        "id": "current",
        "shape": "sphere",
        "radius": 0.06,
        "at": [
          0.18,
          0.1,
          0
        ],
        "color": "amber",
        "finish": "glow"
      }
    ],
    "motions": [
      {
        "id": "rotor_turns",
        "duration": 3,
        "tracks": [
          {
            "kind": "spin",
            "part": "rotor",
            "axis": "z",
            "turns": 1
          }
        ]
      },
      {
        "id": "wind_blows",
        "duration": 1.6,
        "tracks": [
          {
            "kind": "travel",
            "part": "wind_a",
            "path": [
              [
                0,
                0,
                0
              ],
              [
                0,
                0,
                -0.7
              ]
            ]
          },
          {
            "kind": "travel",
            "part": "wind_b",
            "path": [
              [
                0,
                0,
                0
              ],
              [
                0,
                0,
                -0.7
              ]
            ]
          }
        ]
      },
      {
        "id": "current_flows",
        "duration": 2,
        "tracks": [
          {
            "kind": "travel",
            "part": "current",
            "path": [
              [
                0.18,
                0.1,
                0
              ],
              [
                0.9,
                0.1,
                0.25
              ],
              [
                1.6,
                0.1,
                0
              ]
            ]
          },
          {
            "kind": "pulse",
            "part": "current",
            "to": 1.4,
            "cycles": 4
          }
        ]
      }
    ]
  },
  "steps": [
    {
      "id": "overview",
      "title": "A generator on a mast",
      "body": "A wind turbine is a generator lifted into steadier, faster air. The tower carries a housing called the nacelle, and the rotor on its nose faces into the wind.\n\nEverything that makes electricity sits in the nacelle; the tower only holds it up and carries the cable down.",
      "camera": {
        "focus": [],
        "view": "three-quarter"
      },
      "show": [
        "nacelle"
      ],
      "labels": [
        {
          "part": "tower",
          "text": "Tower"
        },
        {
          "part": "nacelle",
          "text": "Nacelle"
        },
        {
          "part": "hub",
          "text": "Rotor"
        }
      ],
      "facts": [
        {
          "label": "Blades",
          "value": "3"
        }
      ]
    },
    {
      "id": "wind-turns-the-rotor",
      "title": "Wind turns the rotor",
      "body": "Each blade is a wing. Air flowing over it produces lift, and because the blades are fixed to a hub, that lift becomes a turning force.\n\nNo rotor can take all the energy out of the air that passes through it: Betz's law caps the share at 16/27, about 59%.",
      "camera": {
        "focus": [
          "rotor",
          "wind_a",
          "wind_b"
        ],
        "view": "front",
        "orbit": 35
      },
      "show": [
        "nacelle"
      ],
      "play": [
        "rotor_turns",
        "wind_blows"
      ],
      "labels": [
        {
          "part": "blade_a",
          "text": "Blade"
        },
        {
          "part": "wind_a",
          "text": "Wind"
        }
      ],
      "facts": [
        {
          "label": "Betz limit",
          "value": "≈ 59%"
        },
        {
          "label": "Rotor speed",
          "value": "10–20 rpm"
        }
      ]
    },
    {
      "id": "inside-the-nacelle",
      "title": "Slow turn in, fast turn out",
      "body": "The rotor turns a thick main shaft only a few times a minute, far too slowly for a compact generator.\n\nA gearbox steps that up by a factor of around a hundred. In the generator, the fast shaft spins magnets past copper windings, and the changing magnetic field drives a current.",
      "camera": {
        "focus": [
          "drivetrain"
        ],
        "view": "side",
        "zoom": 0.8
      },
      "show": [
        "nacelle_glass",
        "drivetrain"
      ],
      "play": [
        "rotor_turns"
      ],
      "labels": [
        {
          "part": "shaft",
          "text": "Main shaft"
        },
        {
          "part": "gearbox",
          "text": "Gearbox"
        },
        {
          "part": "generator",
          "text": "Generator"
        }
      ],
      "facts": [
        {
          "label": "Generator speed",
          "value": "≈ 1,500 rpm"
        }
      ]
    },
    {
      "id": "power-leaves",
      "title": "Power leaves through a cable",
      "body": "The current runs down the tower and out to a transformer at its foot, which raises the voltage so less energy is lost on the way to the grid.",
      "camera": {
        "focus": [
          "cable",
          "transformer"
        ],
        "view": "three-quarter",
        "zoom": 0.9
      },
      "show": [
        "nacelle"
      ],
      "play": [
        "current_flows",
        "rotor_turns"
      ],
      "labels": [
        {
          "part": "cable",
          "text": "Cable"
        },
        {
          "part": "transformer",
          "text": "Transformer"
        }
      ]
    }
  ],
  "sources": [
    {
      "title": "Wind turbine — Wikipedia",
      "url": "https://en.wikipedia.org/wiki/Wind_turbine"
    },
    {
      "title": "Betz's law — Wikipedia",
      "url": "https://en.wikipedia.org/wiki/Betz%27s_law"
    }
  ]
}
```

# Publishing through the API

Base URL: `https://scienced.org/api/v1/explainers`

Create a token under **Explainers → Create → Use your own agent** on
Scienced and send it as `Authorization: Bearer <token>`. A token acts as
the account that made it. `/guide` and `/schema` need no token.

| Method and path | Does |
| --- | --- |
| `GET /guide` | This document, as Markdown. |
| `GET /schema` | The draft as JSON Schema. |
| `POST /validate` | Checks a draft without saving it. Body: the draft. Returns `{ ok, issues, stats }`. |
| `POST /` | Publishes. Body: `{ "draft": {...}, "slug"?, "visibility"?, "changelog"?, "shareStep"? }`. |
| `POST /{slug}/preview` | Changes the share image without adding a version. Send a multipart form with `shareStep`, `shareImage` or `reset=true`. |
| `GET /` | Lists your explainers. |
| `GET /{slug}` | One of your explainers, with the draft its latest version was built from. |
| `DELETE /{slug}` | Deletes one of your explainers and every version of it. |

**Publishing.** Without `slug` a new explainer is created and its slug is
taken from the title. With the `slug` of one of your explainers, a new
version is added to it; publishing an unchanged draft adds nothing.
`visibility` is `private` (the default for a new explainer), `unlisted`
or `public`. `changelog` is a one-line note shown in the version history.
The response gives the page's `url` and the site-relative `shareImage` path.

**Link preview.** Scienced renders the first step for the directory and Open Graph.
To choose another, pass `shareStep` with its exact step ID alongside the
draft or as a form field alongside a manifest and model. To supply your own
1200 × 630 JPEG (up to 1 MB), send a multipart `shareImage` file with
either a `draft` JSON file or the `manifest` and `model` pair.
Choose one override per request. A custom image stays until replaced or reset.
A selected step follows revisions while its ID exists, then falls back to
the first step. Private previews become available when shared.

```sh
curl -H "Authorization: Bearer $TOKEN" -F draft=@draft.json -F shareImage=@share.jpg https://scienced.org/api/v1/explainers
curl -H "Authorization: Bearer $TOKEN" -F shareStep=wind-turns-the-rotor https://scienced.org/api/v1/explainers/my-turbine/preview
```

**Errors** are `{ "error": { "code", "message", "issues"? } }`. Each issue
has a `path` into the draft, such as `steps[2].labels[0].part`, and a
`message`. Fix every issue and send the whole draft again.

A good loop for an agent: fetch `/guide`, write the draft, `POST
/validate` until `ok` is true, publish as `private`, open the `url` to
look at it, then publish again with the same `slug` to refine it.

```sh
curl -sS https://scienced.org/api/v1/explainers/validate \
  -H "Authorization: Bearer $SCIENCED_TOKEN" \
  -H "Content-Type: application/json" \
  --data @draft.json

curl -sS https://scienced.org/api/v1/explainers \
  -H "Authorization: Bearer $SCIENCED_TOKEN" \
  -H "Content-Type: application/json" \
  --data "{\"draft\": $(cat draft.json), \"visibility\": \"unlisted\"}"
```

## Bringing your own model

If you build scenes in Blender or another tool, publish a finished model
instead of a draft: send `POST /` as `multipart/form-data` with a
`model` file (binary glTF 2.0, `.glb`, at most 12 MB) and a
`manifest` field or file holding JSON, plus optional `slug`, `visibility` and
`changelog` fields.

The manifest has the same `title`, `summary`, `steps` and `sources`
as a draft, with these differences:

- `"format": 1` replaces `"draft": 1`.
- `scene` is `{ "toggle": [node names] }`: the nodes steps show and hide.
  A step's `show` may only name nodes listed there.
- A step's `camera` is `{ "position", "target", "fov"? }`, each a point
  or the name of a node in the model (an empty placed where the camera
  should stand or look).
- A step's `play` names animation clips in the model, and each label is
  `{ "anchor": node name, "text" }`.

The model must be self-contained (every buffer and texture embedded) and
may require only `KHR_mesh_quantization`, `EXT_meshopt_compression`,
`EXT_texture_webp`, `KHR_texture_transform` and `KHR_materials_*`
extensions. Every node and clip the manifest names must exist in it. Frame
each step for a 16:10 view, keep y up and work in metres. To sit well beside
other explainers, use the palette above for anything that carries meaning.

## Allowances

Publishing drafts and models through the API is not metered beyond ordinary
rate limits. Explainers generated on the site from a prompt are limited to
50 a month per account.
