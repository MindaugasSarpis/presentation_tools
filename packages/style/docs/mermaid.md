<!-- The Mermaid notes of the data analysis course (lectures/content/theme/mermaid-config.md, blocks-2027 d270e0df). The
     Mermaid set-up itself (setup/mermaid.ts) is part of slidev-addon-course; the styles named here are
     slidev/styles/mermaid-styles.css of this package. -->

# Mermaid Diagrams — Course Style

All mermaid diagrams share one look, the landing page's (tokens in
`theme/styles/tokens.css`): near-transparent nodes with a 1px hairline edge on
the near-black backdrop, `--dim` connectors, Space Grotesk labels in `--fg`,
edge labels as small chips on `--bg`. No gradients, glows or shadows; the one
accent (`--accent`) marks inputs. It is applied **globally** — a fence needs
nothing but the diagram:

````md
```mermaid {scale: 0.8}
graph LR
    A[📥 Raw events] --> B[🧹 Clean] --> C[📊 Histogram]
```
````

## Where the style lives

- **`lectures/content/setup/mermaid.ts`** — the single source of truth:
  `themeVariables` (colours for flowchart / sequence / gitGraph / pie) and
  `themeCSS` (stroke widths, radius, fonts, edge-label chips, semantic class
  colours), plus layout defaults (`flowchart.curve: basis`, spacing). It also
  strips fill / stroke / color from the semantic classDefs below before
  mermaid parses a fence (`recolourClassDefs`): mermaid writes a classDef as
  an inline `!important` style that no stylesheet can override.
- **`theme/styles/mermaid-styles.css`** — only the host element and the
  light-DOM measuring container (label font + measure-only slack). Slidev
  renders each diagram into a **shadow root**, so page CSS cannot style the
  SVG — do not add node/edge rules there.

## Do not add `%%{init: …}%%` blocks

They override the global theme piecemeal and drift. The only accepted use is
a **layout-only** directive when a specific diagram needs different spacing
or must not stretch:

```
%%{init: {'flowchart': {'nodeSpacing': 10, 'rankSpacing': 80, 'useMaxWidth': false}}}%%
%%{init: {'gitGraph': {'showCommitLabel': false}}}%%
```

## Semantic node colours (classDef)

Default nodes are hairline panels. When a diagram needs meaning in colour,
give the node one of these class names. The colours come from `themeCSS`,
keyed on the NAME — whatever fill / stroke / color a classDef spells out is
dropped, so the definitions below (kept for older decks) are only placeholders
that make the class exist:

```
classDef input    fill:#000,stroke:#fff,color:#fff
classDef process  fill:#000,stroke:#fff,color:#fff
classDef output   fill:#000,stroke:#fff,color:#fff
classDef check    fill:#000,stroke:#fff,color:#fff
classDef bad      fill:#000,stroke:#fff,color:#fff
```

| name | meaning | stroke |
|---|---|---|
| `input` (`action`, `highlight`, `accent`) | a source / something you provide | `--accent` |
| `process` (`step`, `stage`) | a transformation — the default look | hairline |
| `output` (`good`, `success`) | a result, a passing state | `--ok` |
| `check` (`decision`, `warning`, `warn`) | a decision point, a validation | `--warn` |
| `bad` (`fail`, `error`) | a failure, a dead end | `#f87171` |

Aliases in parentheses are already used in some decks with the same colours;
prefer the first name in new diagrams. A classDef that also names a class
outside this list is left untouched.

`box` / `transparentBox` / `invisible` (L03 black box, L15 memory hierarchy)
are deliberate "outline only" diagrams and keep their own definitions.

## Palette reference

The values are those of the deck's look: `setup/mermaid.ts` reads them from
`presentation-style/look/colours.js`.

- node fill white at 2 % · hairline stroke `--hair-strong` (solid twin
  `#3a4350`) · page `--bg`
- text `--fg` · edge-label chips `--fg-2` on `--bg` · connectors `--dim`
- `--accent` · `--ok` · `--warn` · failures `#f87171`
- gitGraph lanes: the accent (first branch), then `#e5e7eb`, `--ok`, `--warn`,
  `#94a3b8`, `accent-pale` (the accent mixed half with white, unless the look
  gives it), `#99f6e4`, `#fde68a`; branch names as outlined chips, commit
  hashes in Space Mono

## Sizing

Use the fence's `{scale: …}` to fit the slide (0.6–0.9 typical; 1.0+ for
one-liners). Label metrics (font, weight, letter-spacing) in `themeCSS` and in
the measuring rule of `mermaid-styles.css` must stay identical, or labels are
sized for one font and drawn in another.
