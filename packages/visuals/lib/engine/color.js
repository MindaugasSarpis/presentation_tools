// A colour as the engine takes it: '#rrggbb' or '#rgb', an integer 0xrrggbb, or a CSS colour name ('white',
// 'steelblue'), as three.js's `new Color(x)` takes them (its Color.NAMES, three 0.185). rgb() gives [r, g, b] in
// linear light, the same numbers three's Color gives with its colour management on (setHex / setRGB, then
// SRGBToLinear), so a grain set made in Node matches the one a hand-written builder made with three.
//
//   hexOf(x) → '#rrggbb' (lower case), or null when x is none of those
//   colourOr(x, fallback) → hexOf(x), else hexOf(fallback): a deck's value where the spec's default is a colour
//                           (scene.js paramsOf); anything else (null, '', a word that names no colour, NaN, an object)
//                           takes the default and does not throw
//   rgb(x) → [r, g, b] linear; throws on a value that is no colour (a spec's own colour, at compile)
const lin = (c) => (c < 0.04045) ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4)

export const HEX = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/

// three's Color.NAMES (the CSS colour keywords), name:rrggbb
export const NAMES = Object.fromEntries([
  'aliceblue:f0f8ff antiquewhite:faebd7 aqua:00ffff aquamarine:7fffd4 azure:f0ffff beige:f5f5dc bisque:ffe4c4',
  'black:000000 blanchedalmond:ffebcd blue:0000ff blueviolet:8a2be2 brown:a52a2a burlywood:deb887 cadetblue:5f9ea0',
  'chartreuse:7fff00 chocolate:d2691e coral:ff7f50 cornflowerblue:6495ed cornsilk:fff8dc crimson:dc143c cyan:00ffff',
  'darkblue:00008b darkcyan:008b8b darkgoldenrod:b8860b darkgray:a9a9a9 darkgreen:006400 darkgrey:a9a9a9',
  'darkkhaki:bdb76b darkmagenta:8b008b darkolivegreen:556b2f darkorange:ff8c00 darkorchid:9932cc darkred:8b0000',
  'darksalmon:e9967a darkseagreen:8fbc8f darkslateblue:483d8b darkslategray:2f4f4f darkslategrey:2f4f4f',
  'darkturquoise:00ced1 darkviolet:9400d3 deeppink:ff1493 deepskyblue:00bfff dimgray:696969 dimgrey:696969',
  'dodgerblue:1e90ff firebrick:b22222 floralwhite:fffaf0 forestgreen:228b22 fuchsia:ff00ff gainsboro:dcdcdc',
  'ghostwhite:f8f8ff gold:ffd700 goldenrod:daa520 gray:808080 green:008000 greenyellow:adff2f grey:808080',
  'honeydew:f0fff0 hotpink:ff69b4 indianred:cd5c5c indigo:4b0082 ivory:fffff0 khaki:f0e68c lavender:e6e6fa',
  'lavenderblush:fff0f5 lawngreen:7cfc00 lemonchiffon:fffacd lightblue:add8e6 lightcoral:f08080 lightcyan:e0ffff',
  'lightgoldenrodyellow:fafad2 lightgray:d3d3d3 lightgreen:90ee90 lightgrey:d3d3d3 lightpink:ffb6c1 lightsalmon:ffa07a',
  'lightseagreen:20b2aa lightskyblue:87cefa lightslategray:778899 lightslategrey:778899 lightsteelblue:b0c4de',
  'lightyellow:ffffe0 lime:00ff00 limegreen:32cd32 linen:faf0e6 magenta:ff00ff maroon:800000 mediumaquamarine:66cdaa',
  'mediumblue:0000cd mediumorchid:ba55d3 mediumpurple:9370db mediumseagreen:3cb371 mediumslateblue:7b68ee',
  'mediumspringgreen:00fa9a mediumturquoise:48d1cc mediumvioletred:c71585 midnightblue:191970 mintcream:f5fffa',
  'mistyrose:ffe4e1 moccasin:ffe4b5 navajowhite:ffdead navy:000080 oldlace:fdf5e6 olive:808000 olivedrab:6b8e23',
  'orange:ffa500 orangered:ff4500 orchid:da70d6 palegoldenrod:eee8aa palegreen:98fb98 paleturquoise:afeeee',
  'palevioletred:db7093 papayawhip:ffefd5 peachpuff:ffdab9 peru:cd853f pink:ffc0cb plum:dda0dd powderblue:b0e0e6',
  'purple:800080 rebeccapurple:663399 red:ff0000 rosybrown:bc8f8f royalblue:4169e1 saddlebrown:8b4513 salmon:fa8072',
  'sandybrown:f4a460 seagreen:2e8b57 seashell:fff5ee sienna:a0522d silver:c0c0c0 skyblue:87ceeb slateblue:6a5acd',
  'slategray:708090 slategrey:708090 snow:fffafa springgreen:00ff7f steelblue:4682b4 tan:d2b48c teal:008080',
  'thistle:d8bfd8 tomato:ff6347 turquoise:40e0d0 violet:ee82ee wheat:f5deb3 white:ffffff whitesmoke:f5f5f5',
  'yellow:ffff00 yellowgreen:9acd32',
].join(' ').split(' ').map((e) => e.split(':')))

export function hexOf(x) {
  if (typeof x === 'number') return Number.isInteger(x) && x >= 0 && x <= 0xffffff ? '#' + x.toString(16).padStart(6, '0') : null
  if (typeof x !== 'string') return null
  const m = HEX.exec(x)
  if (m) return '#' + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]).toLowerCase()
  const n = NAMES[x.toLowerCase()]
  return n ? '#' + n : null
}

export const colourOr = (x, fallback) => hexOf(x) ?? hexOf(fallback)

export function rgb(x) {
  const hex = hexOf(x)
  if (!hex) throw new Error(`colour ${JSON.stringify(x)} is not #rrggbb, #rgb, an integer 0xrrggbb or a CSS colour name`)
  const h = parseInt(hex.slice(1), 16)
  return [lin((h >> 16 & 255) / 255), lin((h >> 8 & 255) / 255), lin((h & 255) / 255)]
}
