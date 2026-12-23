// Text stays as typed: without this, Markdown turns "(C)" into a copyright sign, "(R)", "(TM)" and "+-" into signs and "--" into a
// dash. The notes do none of that, and a grade or a part of a problem is written "(C)". Quotation marks are still curled.
export default { slidev: { markdown: { markdownSetup(md: any) { md.disable('replacements') } } } }
