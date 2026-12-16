// A scene's data files (pure JS): an input that is a file on the visuals-data release, not JSON in the unit.
//
//   inputs.<k>: { file, release, sha256, size, from?, src?, layout, licence, provenance }
//     file      the data file's name (visual.json's `data` lists it; a deck's build fetches and ships it)
//     src       where the stage fetches it (default visual-data/<file>; a deck's object may name another)
//     layout    { magic, header: json, stride, count }: four bytes of magic, a u32 (little-endian) count of header
//               bytes, the JSON header, then `count` records of `stride` bytes; `count` names the header's field
//               that holds the number of records (globe 2.0.0's 'GLBE' file: 8-byte records of lon, lat, four bytes)
//
//   decode(bytes, layout, what) → { head, records: { bytes, offset, count, stride } }   bytes: a Uint8Array
//   isFile(input) → whether the input is a data file
//   srcOf(input, file) → the path the stage fetches
//
// A spec reads a data file through input paths: `earth.head.inst` (a field of its header), `earth.records` (the
// records, for the `points` form). The compiler reads the file from the visuals cache (lib/data.mjs), checked
// against its sha256; the stage fetches it as the builder starts and draws once it is in.
export const isFile = (i) => i != null && typeof i === 'object' && typeof i.file === 'string'
export const srcOf = (i) => (typeof i.src === 'string' && i.src ? i.src : `visual-data/${i.file}`)

export function decode(bytes, layout, what = 'the input') {
  if (!(bytes instanceof Uint8Array)) throw new Error(`${what}: not bytes`)
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const magic = String.fromCharCode(...bytes.subarray(0, 4))
  if (layout.magic && magic !== layout.magic) throw new Error(`${what}: not a ${layout.magic} file (it starts '${magic}')`)
  if (layout.header !== 'json') throw new Error(`${what}: layout.header '${layout.header}' is not json`)
  const hn = dv.getUint32(4, true)
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hn)))
  const count = head[layout.count], stride = layout.stride, offset = 8 + hn
  if (!Number.isInteger(count) || count < 0) throw new Error(`${what}: the header's '${layout.count}' is not a count`)
  if (offset + count * stride > bytes.byteLength) throw new Error(`${what}: ${count} records of ${stride} bytes do not fit in its ${bytes.byteLength} bytes`)
  return { head, records: { bytes, offset, count, stride } }
}
