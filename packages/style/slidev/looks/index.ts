// Every look of the theme. A look is looks/<name>.css, whose rules all start with `.<name>` or `html.<name>`, and, if it has
// faces of its own, looks/<name>/fonts.css. A deck chooses one with `look: <name>` in its headmatter; global-top.vue then puts
// the class <name> on <html>. Without a look no rule of these files applies, and a face loads only where a rule names it.
import.meta.glob(['./*/fonts.css', './*.css'], { eager: true })
