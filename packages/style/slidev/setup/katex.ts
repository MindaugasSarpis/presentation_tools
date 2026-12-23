// The macros of the notes in $...$ and $$...$$ of a slide. NOTES_MACROS is the path of their macros.json, { "\\name": "TeX" };
// without it nothing changes. <NoteEq> has them from provideNotes (../notes.mjs).
import fs from 'node:fs'

export default () => {
  const file = process.env.NOTES_MACROS
  return file ? { macros: JSON.parse(fs.readFileSync(file, 'utf8')) } : {}
}
