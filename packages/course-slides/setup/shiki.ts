// Slidev shiki setup (no @slidev/types import — not hoisted under pnpm;
// defineShikiSetup is an identity helper, a plain function works the same).
//
// Slidev's RUNTIME (Monaco) highlighter only bundles its default languages
// (markdown, vue, js, ts, html, css) — static fences are highlighted at build
// time with the full grammar set, but `{monaco-run}` editors tokenize at
// runtime and rendered monochrome for python. Register the grammars our
// interactive blocks actually use.
//
// Token colours: a small course theme on the landing's tokens instead of
// vitesse, with COMMENTS READABLE on a projector: many decks print a line's
// result as a `# …` comment, so a comment is content. Keywords, functions,
// strings and numbers have clearly different hues (violet, blue, green,
// orange): the pale tints of before (Oct 2026) read as white on a projector.

// The values are the look's (presentation-style, tokens.json `code` and looks/<name>.json). In Node, where static code is
// coloured at build time, each is a CSS variable with its base value; in the browser, for Monaco, the value itself.
import { code } from 'presentation-style/look/colours.js'

const { fg, comment, dim, accent, keyword: kw, function: fn, string: str, number: num } = code
/** the accent with an alpha, for Monaco (the browser has the value; Node never reads these) */
const tint = (alpha: string) => (accent.startsWith('#') ? accent + alpha : '#00000000')

const courseDark = {
  name: 'course-dark',
  type: 'dark',
  // Monaco reads these too (shikiToMonaco passes `colors` through): no boxed
  // current line, a cyan cursor, thin translucent scrollbars.
  colors: {
    'editor.background': '#00000000',
    'editor.foreground': fg,
    'editor.lineHighlightBackground': '#ffffff08',
    'editor.lineHighlightBorder': '#00000000',
    'editor.selectionBackground': tint('33'),
    'editor.inactiveSelectionBackground': tint('1a'),
    'editorCursor.foreground': accent,
    'editorLineNumber.foreground': '#5b6573',
    'editorLineNumber.activeForeground': dim,
    'editorIndentGuide.background1': '#ffffff0f',
    'editorBracketMatch.border': '#00000000',
    'editorBracketMatch.background': tint('1f'),
    'scrollbar.shadow': '#00000000',
    'scrollbarSlider.background': '#ffffff1f',
    'scrollbarSlider.hoverBackground': '#ffffff33',
    'scrollbarSlider.activeBackground': tint('55'),
  },
  tokenColors: [
    { settings: { foreground: fg } },
    { scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: comment, fontStyle: '' } },
    { scope: ['keyword', 'storage', 'storage.type', 'keyword.operator.logical', 'keyword.operator.word',
      'keyword.control'], settings: { foreground: kw } },
    { scope: ['support.type.property-name', 'entity.name.tag', 'markup.heading', 'entity.name.section'],
      settings: { foreground: accent } },
    { scope: ['string', 'string.quoted', 'markup.inline.raw', 'markup.raw', 'string.unquoted'], settings: { foreground: str } },
    { scope: ['constant.numeric', 'constant.language', 'constant.character', 'constant.other', 'support.constant'],
      settings: { foreground: num } },
    { scope: ['entity.name.function', 'support.function', 'meta.function-call.generic', 'entity.name.type',
      'entity.name.class', 'support.class', 'support.type', 'entity.other.attribute-name'],
      settings: { foreground: fn } },
    { scope: ['punctuation', 'meta.brace', 'punctuation.definition.list.begin.markdown',
      'punctuation.definition.heading', 'markup.list'], settings: { foreground: dim } },
    { scope: ['keyword.operator'], settings: { foreground: accent } },
    { scope: ['variable', 'variable.parameter', 'variable.other', 'meta.definition.variable'], settings: { foreground: fg } },
    { scope: ['markup.bold'], settings: { foreground: fg, fontStyle: 'bold' } },
    { scope: ['markup.italic'], settings: { foreground: fg, fontStyle: 'italic' } },
    { scope: ['markup.underline.link', 'string.other.link'], settings: { foreground: accent } },
  ],
}

export default () => ({
  themes: {
    dark: courseDark,
    light: courseDark,
  },
  langs: [
    'markdown', 'vue', 'javascript', 'typescript', 'html', 'css',
    // 'py' too: monaco registers language ids verbatim from this list, and
    // our fences say ```py — without the alias the tokenizer never attaches.
    'python', 'py', 'bash', 'yaml', 'json',
  ],
})
