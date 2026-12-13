// Slidev merges a vite.config from the theme, each addon and the deck: this one reaches every deck
// that uses the addon. It serves and emits the visuals' data at visual-data/ (lib/data.mjs), and
// keeps the addon out of Vite's pre-bundle, so its builders and the stage share one engine module
// (slidev-addon-stage's vite.config.js does the same for itself).
import { visualData } from './lib/data.mjs';

export default {
  optimizeDeps: { exclude: ['slidev-addon-visuals', 'slidev-addon-stage', 'three'] },
  plugins: [visualData()],
};
