// The addon's setup: every library visual's builder joins the stage's registry before it boots
// (a plain function, as the stage's own example: Slidev calls it with { app, router }).
import { registerBuilder } from 'slidev-addon-stage'
import { installVisuals } from '../index.js'

export default () => {
  if (typeof window !== 'undefined' && (window as any).__slidevVisualsInstalled) return
  if (typeof window !== 'undefined') (window as any).__slidevVisualsInstalled = true
  installVisuals(registerBuilder)
}
