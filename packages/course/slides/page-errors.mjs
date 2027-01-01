// What a gate takes for an error on a page: what nothing caught (`pageerror`), and what Vue caught in a component (a hook, a
// watcher, a render, an event handler) and wrote to the console. A built deck says the second kind nowhere else.
// Left out: the screen lock, which a headless browser refuses, and a file that did not load (a clip that is not on this machine).
export function onPageError(page, add) {
  const say = (text) => { if (!/Wake Lock/i.test(text)) add(text.split('\n')[0]) }
  page.on('pageerror', (e) => say(String(e)))
  page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) say(m.text()) })
}
