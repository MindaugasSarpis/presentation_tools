// The check deck's square-on station, for deck.mjs (which builds it) and fidelity.mjs (which measures it): one tile
// `size` units wide and one photograph `width` × `height`, each seen from `dist` away along the camera's axis.
export const FLAT = { tile: { size: 4, dist: 9.2 }, panel: { width: 8, height: 6, dist: 9.2 } }
// the photo's box on a tile one unit wide (tile.js BOX): the tile less its rim of 3/130
export const BOX_W = 1 - 6 / 130, BOX_H = 0.8660254037844386 - 6 / 130
