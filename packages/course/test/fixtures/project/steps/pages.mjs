// fails without naming a place when topic.yml lists a page that is not there
import { existsSync, readFileSync } from 'node:fs'
const dir = `topics/${process.argv[2]}-circles`, pages = /pages: \[(.*)\]/.exec(readFileSync(`${dir}/topic.yml`, 'utf8'))[1].split(', ')
const gone = pages.filter((p) => p !== 'problems.md' && !existsSync(`${dir}/${p}`))
if (gone.length) { console.error(`pages not written: ${gone.join(', ')}`); process.exit(1) }
