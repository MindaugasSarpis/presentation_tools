// The look of a course (presentation-style, looks/<name>.json or <content>/looks/<name>.json) for what is not a deck: the
// list page and the workbook. Chosen by course.yml `slides.look`; `--look <name>` on a command, or $PRESENTATION_LOOK,
// replaces it for one run. A deck reads its own through presentation-style's Vite plugin.
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { CONTENT, LOOK, ROOT } from './root.mjs'

export const LOOK_DIRS = [join(CONTENT, 'looks')]
const at = (() => { for (const from of [join(ROOT, 'package.json'), import.meta.url]) try { return createRequire(from).resolve('presentation-style/look') } catch {} return null })()
/** presentation-style's look module, or null when the course does not have the package. */
export const style = at ? await import(at) : null
if (LOOK && !style) throw new Error(`course.yml names the look "${LOOK}", and ${ROOT} has no presentation-style with looks (0.3.0 or later): install it`)
export const styleRequire = at ? createRequire(at) : null
/** The course's look with its values, or null without presentation-style. `name`: another look. */
export const courseLook = (name = (LOOK && process.env.PRESENTATION_LOOK) || LOOK) => style?.loadLook(name, { dirs: LOOK_DIRS }) ?? null
