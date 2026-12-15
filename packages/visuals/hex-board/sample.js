// The board the library shows when a deck hands in none: nineteen places named after particles, three of them
// with a test picture (pictures.js), the rest with their initial. No one's face: the preview and the goldens draw
// this. Its slots, years and groups are those of a small research group's board (who came when, who left, who
// works on what), so every movement the builder has is in it.
export const SAMPLE = {
  photos: '',
  tiles: [
    { id: 'proton', name: 'Proton', photo: 'test:portrait', pos: '50% 40%', slot: [3, 1], from: 2024, lead: true },
    { id: 'neutron', name: 'Neutron', slot: [3, 0], from: 2024 },
    { id: 'electron', name: 'Electron', slot: [2, 1], from: 2024 },
    { id: 'muon', name: 'Muon', photo: 'test:chart', pos: '50% 40%', slot: [4, 1], from: 2024 },
    { id: 'photon', name: 'Photon', slot: [4, 2], from: 2024 },
    { id: 'gluon', name: 'Gluon', slot: [2, 2], from: 2024, left: 2026 },
    { id: 'pion', name: 'Pion', photo: 'test:portrait', pos: '50% 40%', slot: [3, 2], from: 2024, left: 2026 },
    { id: 'kaon', name: 'Kaon', slot: [2, 0], from: 2024, left: 2026 },
    { id: 'lambda', name: 'Lambda', slot: [4, 0], from: 2024, left: 2026 },
    { id: 'sigma', name: 'Sigma', slot: [1, 1], from: 2024 },
    { id: 'omega', name: 'Omega', slot: [5, 1], from: 2024 },
    { id: 'xi', name: 'Xi', slot: [1, 0], from: 2024 },
    { id: 'neutrino', name: 'Neutrino', slot: [5, 0], from: 2025 },
    { id: 'positron', name: 'Positron', slot: [1, 2], from: 2025 },
    { id: 'tau', name: 'Tau', slot: [2, 3], from: 2025, left: 2026 },
    { id: 'pentaquark', name: 'Pentaquark', slot: [4, 3], from: 2025 },
    { id: 'charm', name: 'Charm', photo: 'test:chart', pos: '50% 100%', slot: [5, 2], from: 2025 },
    { id: 'beauty', name: 'Beauty', photo: 'test:portrait', pos: '-37% 40%', zoom: 1.3, slot: [6, 1], from: 2026 },
    { id: 'higgs', name: 'Higgs', slot: [6, 2], from: 2027 },
  ],
  open: [[6, 0], [6, 3]],
  openFrom: 2027,
  states: [
    { year: 2024 }, { year: 2025 }, { year: 2026 }, { year: 2027 },
    { year: 2027, focus: ['proton', 'neutrino', 'electron', 'photon', 'positron', 'beauty', 'higgs', 'pentaquark', 'sigma', 'xi'] },
    { year: 2027, focus: ['muon', 'neutron', 'charm', 'omega'] },
    { year: 2027, focus: ['proton', 'electron', 'neutrino', 'pentaquark'] },
    { year: 2027, part: true },
  ],
}
