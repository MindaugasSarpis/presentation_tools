import { fileURLToPath } from 'node:url'; import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { join } from 'node:path'; import { tmpdir } from 'node:os'; import { spawnSync } from 'node:child_process'
import { scratchDir } from '../lib/tmp.mjs'
export const fix = (p) => fileURLToPath(new URL(`./fixtures/${p}`, import.meta.url))
export const text = (p) => readFileSync(fix(p), 'utf8')
export const BIN = fileURLToPath(new URL('../bin/course.mjs', import.meta.url))
export const cli = (...a) => { const r = spawnSync(process.execPath, [BIN, ...a], { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr } }
// a changed copy of a fixture in a temporary folder
export const variant = (p, ...subs) => { let s = text(p); for (const [a, b] of subs) { if (!s.includes(a)) throw new Error(`fixture ${p} has no "${a}"`); s = s.replace(a, b) } const f = join(scratchDir('course-'), p.replace(/\//g, '-')); writeFileSync(f, s); return f }
