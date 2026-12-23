// a fault for each "simply": file:line what
import { readFileSync } from 'node:fs'
let n = 0
for (const f of process.argv.slice(2)) readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/\bsimply\b/.test(l)) { console.log(`${f}:${i + 1} word a filler word (simply)`); n++ } })
console.log(`${process.argv.length - 2} files`)
process.exit(n ? 1 : 0)
