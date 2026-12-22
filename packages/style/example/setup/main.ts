import { provideNotes } from '../../slidev/notes.mjs'

const labels = {
  'eq-a': { number: 'P2.1', tex: '\\E^2 = p^2 + m^2.' },
  'eq-stop': { number: 'P2.2', tex: '\\left. \\frac{dN}{dp} \\right.' },
  'eq-broken': { number: 'P2.3', tex: '\\frac{1' },
  'fig-a': { number: 'P2.1' },
}
const figure = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 10'%3E%3Cpath d='M1 9L19 1' stroke='white'/%3E%3C/svg%3E"
export default ({ app }: any) => provideNotes(app, { labels, macros: { '\\E': 'E' }, figures: { 'fig-a': figure } })
