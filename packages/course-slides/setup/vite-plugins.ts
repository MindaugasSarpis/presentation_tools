// The deck's own content for the addon's components (lib/vite/content.mjs): virtual:course-datasets (<DataCard>) and
// virtual:course-data (useData), found in the deck's folder; the headmatter keys `courseDatasets` and `courseData`
// change the file and the folder. Slidev calls this with its resolved options (@slidev/cli 53, setupVitePlugins).
// No @slidev/types import (not hoisted under pnpm); a plain function works the same as defineVitePluginsSetup.
import { lookPlugin } from 'presentation-style/look/vite.mjs'
import { courseContent } from '../lib/vite/content.mjs'

export default (options: { userRoot: string, data: { headmatter: Record<string, unknown> } }) => [
  // the look (`look:`), for a deck whose theme is not presentation-style; with that theme this copy stands back
  lookPlugin({ root: options.userRoot, headmatter: options.data?.headmatter ?? {} }),
  courseContent({ root: options.userRoot, headmatter: options.data?.headmatter ?? {} }),
]
