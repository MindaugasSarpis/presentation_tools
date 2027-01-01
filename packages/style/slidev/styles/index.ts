import '@slidev/client/styles/layouts-base.css'
import './fonts.css'
import './tokens.css'
import './layouts.css'
import './custom-slides.css'
import './mermaid-styles.css'
import './animations.css'
import './code.css'
import './monaco.css'
// The figures' face and sizes: interactive parts read --font-figure. A deck that draws no such figure loads no font file.
import '../figure-look/figure-look.css'
import './signs/signs.css'
// Sliders and checkboxes of the browser in a dark deck: WebKit drew them black on black.
import './scheme.css'
// The looks (../looks/): each is scoped to the class a deck names with `look:`, so a deck without one is drawn as before.
import '../looks/index.ts'
// Rules of the look's own, looks/<name>.css beside its JSON file: empty here, answered by ../../look/vite.mjs.
import './look-rules.css'
