import { NOTE } from './index.mjs'

const NAMES = { accent: 'pAccent', warn: 'pWarn', ok: 'pOk', dim: 'pDim', c1: 'pC1', c2: 'pC2', c3: 'pC3', c4: 'pC4', c5: 'pC5', c6: 'pC6' }

export const pstyleSty = ({ light, notes: { print: p } }) => `% ${NOTE}
% Page, fonts and colours of the typeset notes, and nothing else: headings and numbering are in template.tex.
\\NeedsTeXFormat{LaTeX2e}
\\ProvidesPackage{pstyle}
\\RequirePackage[textwidth=${p.textwidth},textheight=${p.textheight},centering]{geometry}
\\RequirePackage{fontspec}            % Latin Modern, the default of fontspec, for text and mathematics
\\RequirePackage{xcolor}
${Object.entries(NAMES).map(([k, n]) => `\\definecolor{${n}}{HTML}{${light[k].slice(1).toUpperCase()}}`).join('\n')}
\\definecolor{pLink}{HTML}{${p.link.slice(1).toUpperCase()}}
\\linespread{${p.leading}}
\\endinput
`
