// Pins: where a visual's anchors are on screen, sent as each frame is drawn, so a word on the slide can stay
// beside its part while the camera or the form moves (<VisualPin of="lis" anchor="block">, components/).
//
//   pinEvents(points, group, name, pins, shown?)   pins: [[id, Vector3 in the group's frame], …]; shown: () => whether
//   the form shows (not sent while it is only drawn hidden, to warm its buffers)
//
// The event `slidev-visuals:pin` on window: detail { name, pins: { id: [x, y] } }, x and y as shares of the
// frame (0, 0 its top left). The camera is only known as a frame is drawn, hence onBeforeRender of the
// form's own points; nothing is sent while the form is hidden, and an anchor behind the camera is left out
// (its pin stays where it was).
import { Vector3 } from 'three'

export const PIN_EVENT = 'slidev-visuals:pin'

export function pinEvents(points, group, name, pins, shown = () => true) {
  if (!pins?.length || typeof window === 'undefined') return
  const v = new Vector3()
  points.onBeforeRender = (_renderer, _scene, camera) => {
    if (!shown()) return
    const out = {}
    for (const [id, p] of pins) { v.copy(p).applyMatrix4(group.matrixWorld).project(camera); if (v.z < 1) out[id] = [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5] }
    window.dispatchEvent(new CustomEvent(PIN_EVENT, { detail: { name, pins: out } }))
  }
}
