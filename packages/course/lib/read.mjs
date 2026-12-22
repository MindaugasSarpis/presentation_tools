// Reading files: a file that is missing, closed or broken is one kind of error, which names the file.
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'

export class Unreadable extends Error {}
export function readText(file) {
  try { return readFileSync(file, 'utf8') } catch (e) { throw new Unreadable(`${file}: cannot be read (${e.code})`) }
}
const parsed = (file, kind, f) => { const t = readText(file); try { return f(t) } catch (e) { throw new Unreadable(`${file}: not ${kind}: ${e.message.split('\n')[0]}`) } }
export const readYaml = (file) => parsed(file, 'valid YAML', (t) => parse(t))
export const readJson = (file) => parsed(file, 'valid JSON', JSON.parse)
