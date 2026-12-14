# lhc-fcc-rings

## 1.0.0 (14 Dec 2026)

Home, 13 Dec, from the owner on LPPM's last slide: "last one shouldn't be static as well".

- Into the library: Užsikrauk karjerai's `accel` (its `setup/accel.js`, 24 Oct 2026), the scene Licėjus recorded as close2.mp4 and LDFK cut to lhcb_to_fcc2.mp4. The map (`input/accel_map.json`, OpenStreetMap and Natural Earth) is built into the package; the grains come from a seeded generator, so every build draws the same ones. About 113 000 grains at tier 0, one draw call.
- Steps: 1 shown, still but for the beams; 2 the form swings slowly (±7° about the vertical through the FCC's centre, once in 96 s, eased in over 12 s; it dies away over 3 s when step 2 is left).
- Presets: `clip-end` is the camera of the clip's last frame (Karjera's path at 45.21 s, fitted to the frame: correlation 0.98); `after` goes on from there along the path the clip's camera was on and slows to rest over 24 s; `drift` and `look` are the rest pose.
- The hand-off: `<VisualAfterClip visual="lhc-fcc-rings" preset="after" :origin="[…]" :steps="{ rings: 2 }">` on the clip's slide. The slide stands at `clip-end` under the clip; as the clip ends the camera takes `after`, the world wakes and the clip fades out over the same picture drawn live.
- Pins: `lhc`, `lhcEast`, `fcc`, `p8`, `fccShaft`, `centre` (`<VisualPin of="rings" anchor="lhc">`), so the rings' names follow them.
- The probe on d3d12 (RTX 5080): 60 fps at tier 0 and tier 2.
