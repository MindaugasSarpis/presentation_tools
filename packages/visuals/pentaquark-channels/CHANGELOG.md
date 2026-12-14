# pentaquark-channels

## 1.0.0 (14 Dec 2026)

The owner, on LPPM's slide 10 (AUGUSTAS): "show like a heatmap with possible pentaquark channels in 3d where the output is".

- A field of towers, one a b-hadron decay channel in which a hidden-charm pentaquark is, or could be, searched for. Height and colour are the channel's status and nothing else: a state observed (tall, white), evidence (pale blue), searched without a signal (blue), the decay seen with no pentaquark search published (a low step), proposed in print with the decay not yet seen (a dashed tile, grains rising from it).
- The table is `input/channels.json`: 25 channels in five rows by the system a state would show in, each with its sources, a confidence and a note. 2 observed, 3 evidence, 3 searched, 9 decay seen, 8 unexplored, as of 14 Dec 2026. It was compiled from LHCb's papers, the PDG's 2026 review of pentaquarks and the papers that propose the open channels; absence was checked against the INSPIRE list of LHCb papers and the PDG review (conference notes were not). The claims are in the talks' facts bank.
- Step 1 plays an order: the tiles land (their grains come from `from`, where a deck's schematic has its output), the channels with a state or evidence rise first (Λb⁰ → J/ψ p K⁻ leading), then the searched ones, then the open field. Reached from another step than 0 it stands complete.
- `<PentaquarkChannelLabels>` (the addon's component) puts each channel's name under its tile, the system at the left of each row and the legend; the labels follow their tiles (pins) and come up with their towers. Without a running world they stand where `pose` puts them.
- Every second row stands half a step to the right, and the towers are low (1.6 units at most), so no tower stands over the label of the row behind from the presets' side.
- About 60 000 grains at tier 0, one draw call. The probe on d3d12 (RTX 5080): 60 fps at tier 0 and tier 2.
