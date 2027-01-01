// A folder under the system's temporary directory, removed when this process exits, also after a failure.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const made = []
process.on('exit', () => { for (const d of made) try { rmSync(d, { recursive: true, force: true }) } catch { /* the next one still goes */ } })

export function scratchDir(prefix) {
  const d = mkdtempSync(join(tmpdir(), prefix))
  made.push(d)
  return d
}
