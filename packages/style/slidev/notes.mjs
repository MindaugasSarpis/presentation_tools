// Gives a deck the equations and figures of its notes, for <NoteEq> and <NoteFig>. In the deck's setup/main.ts:
//
//   import { defineAppSetup } from '@slidev/types'
//   import { provideNotes } from 'presentation-style/slidev/notes.mjs'
//   import labels from '../../_generated/labels.json'      // written from the built notes: { id: { number, tex } }
//   import macros from '../../_generated/macros.json'      // { "\\name": "TeX" }
//   export default defineAppSetup(({ app }) => provideNotes(app, { labels, macros, figures: { 'fig-a': url } }))
export const NOTES = 'presentation-style:notes'
export const provideNotes = (app, { labels, macros = {}, figures = {} }) => app.provide(NOTES, { labels, macros, figures })
