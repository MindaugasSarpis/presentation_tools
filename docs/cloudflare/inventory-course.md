# CERN_lessons_on_data_analysis release assets: what the live site uses

Inventory of 23 Dec 2026, read-only. Sources: the release asset list ; a crawl of the live site with every lazy Slidev chunk followed (landing, the nine released decks 01-09, /all/ and its seven draft copies /all/10..16/, the unlisted /ataskaita/ page, the workbook (24 pages) and /ff2026/ (56 pages)); `git grep` of the checkout (slides, parked, workbook, landing, scripts).

Every built-JS hit for a used video is a `<VideoPlayer src=...>` call; the speaker notes of these decks do not name files. HTML comments are compiled into the JS as comment nodes and are told apart below. No other repo (outreach_talks, presentation_tools) links to this repo's releases.

Categories: **live** = played by a released deck linked from the landing; **draft** = played only by a draft deck built under /all/<slug>/ (reachable, noindex, not on the landing); **report** = linked only from the unlisted /ataskaita/ page; **parked** = only in a parked, unbuilt slide file; **comment** = named only in an HTML comment; **none** = nothing.

## Release `videos` (53 files, 3.34 GB)

| File | MB | Used by | Category | Sure |
|---|---:|---|---|---|
| ATLAS-FOOTAGE-2022-004-002-1080p_Shaft.mp4 | 7.9 | nothing (only videos/manifest.toml and docs) | none | high |
| ATLAS-VIDEO-2021-001-001-1080p.mp4 | 33.9 | nothing (only videos/manifest.toml and docs) | none | high |
| atoms.mp4 | 51.1 | live: 01-orientation | live | high |
| blue_ghost_lunar_orbit.mp4 | 68.6 | live: 01-orientation | live | high |
| Cassini_Grand_Finale_NO_VO.mp4 | 15.8 | live: 01-orientation | live | high |
| CERN-FOOTAGE-2023-019-001-2160p.mp4 | 31.5 | nothing (only videos/manifest.toml and docs) | none | high |
| CERN-FOOTAGE-2024-006-001.mp4 | 5.7 | live: 01-orientation | live | high |
| CERN-FOOTAGE-2024-010-002.mp4 | 12.5 | nothing (only videos/manifest.toml and docs) | none | high |
| CERN-VIDEO-2020-064-001-2160p.mp4 | 21.8 | nothing (only videos/manifest.toml and docs) | none | high |
| CERN_Data_Centre_Drone.mp4 | 125.4 | nothing (only videos/manifest.toml and docs) | none | high |
| cern_footage_2022_013_001_1080p_lhc.mp4 | 130.2 | live: 01-orientation | live | high |
| cern_footage_2022_042_001.mp4 | 15.3 | nothing (only videos/manifest.toml and docs) | none | high |
| cern_footage_2022_042_002.mp4 | 10.0 | parked only: lectures/content/parked/02_cut_slides.md (not built) | parked | high |
| cern_footage_2022_042_003.mp4 | 9.5 | parked only: lectures/content/parked/02_cut_slides.md (not built) | parked | high |
| cern_footage_2022_042_004.mp4 | 22.8 | parked only: lectures/content/parked/02_cut_slides.md (not built) | parked | high |
| CERN_Overview_Short.mp4 | 3.7 | live: 01-orientation | live | high |
| cern_video_2015_024_001.mp4 | 101.9 | live: 02-intro-to-data | live | high |
| cern_video_2019_050_008_1080ph265.mp4 | 45.5 | live: 01-orientation | live | high |
| Cloud_Chamber_Audio.mp4 | 37.0 | live: 01-orientation | live | high |
| CPU_vs_GPU_Demo.mp4 | 52.6 | live: 09-hardware-fitting-reproducibility; also draft copy all/15-computing-infrastructure | live | high |
| DRAM_Cell_1T1C.mp4 | 38.3 | live: 09-hardware-fitting-reproducibility | live | high |
| Drone_Climbing_Mountain.mp4 | 17.5 | live: 01-orientation | live | high |
| EUV_Lithography_IBM.mp4 | 23.4 | nothing (only videos/manifest.toml and docs) | none | high |
| EUV_Machine_3D.mp4 | 45.1 | live: 09-hardware-fitting-reproducibility | live | high |
| Expansion_Funnel_H264_1080p.webm | 3.6 | live: 01-orientation | live | high |
| ff_zoom_master.mp4 | 251.6 | live: 01-orientation | live | high |
| GPU_Inside_GA102.mp4 | 58.1 | nothing (only videos/manifest.toml and docs) | none | high |
| GPU_vs_CPU_Ship_Jet.mp4 | 66.4 | live: 09-hardware-fitting-reproducibility | live | high |
| Gradient_Descent_3B1B.mp4 | 2.2 | live: 09-hardware-fitting-reproducibility | live | high |
| GTC_2020_1080p.mp4 | 37.0 | nothing (only videos/manifest.toml and docs) | none | high |
| How_Computer_Memory_Works.mp4 | 619.2 **(>512 MB)** | unlisted draft copy only: all/15-computing-infrastructure (linked from /all/ and /ataskaita/, not from the landing) | draft | high |
| Hubble.mp4 | 17.7 | live: 01-orientation | live | high |
| Inside_a_CPU_Zoom.mp4 | 97.3 | nothing (only videos/manifest.toml and docs) | none | high |
| Laptop_CPU_Teardown.mp4 | 76.7 | live: 09-hardware-fitting-reproducibility | live | high |
| LHCb.mp4 | 6.1 | live: 01-orientation | live | high |
| lhcb_thanks.mp4 | 115.6 | live: 01-orientation | live | high |
| Milky_Way_Sim_Audio.mp4 | 57.4 | nothing (only videos/manifest.toml and docs) | none | high |
| NASA_Mars_Mariner_4_Pan_Audio.mp4 | 3.3 | live: 01-orientation | live | high |
| Perseverance_Rover_Landing_NASA.mp4 | 229.8 | nothing (only videos/manifest.toml and docs) | none | high |
| Perseverence_Rover_Landing_NASA.mp4 | 33.9 | live: 01-orientation | live | high |
| QGP_Formation.mp4 | 8.5 | live: 01-orientation | live | high |
| saturn_v_launch_nasa.mp4 | 145.3 | live: 01-orientation | live | high |
| Skylapse.mp4 | 151.5 | nothing (only videos/manifest.toml and docs) | none | high |
| Stars_Pan_Audio.mp4 | 1.7 | live: 01-orientation | live | high |
| Technology_Size_Comparison.mp4 | 53.1 | live: 03-how-computers-work | live | high |
| Telescope.mp4 | 10.6 | live: 01-orientation | live | high |
| Transistor_FinFET_Switch.mp4 | 28.5 | live: 09-hardware-fitting-reproducibility | live | high |
| Voyage_in_to_the_world_of_atoms.mp4 | 21.0 | nothing plays it: named only in an HTML comment in 01-orientation (the film is now atoms.mp4) | comment | high |
| VU_VM.mp4 | 153.3 | nothing (only videos/manifest.toml and docs) | none | high |
| VU_VM_Zoom.mp4 | 59.3 | nothing (only videos/manifest.toml and docs) | none | high |
| Webb_Reel.mp4 | 53.4 | live: 01-orientation | live | high |
| Willow_Quantum_Chip.mp4 | 16.9 | live: 09-hardware-fitting-reproducibility | live | high |
| WLCG_Grid_Live.mp4 | 36.4 | live: 09-hardware-fitting-reproducibility | live | high |

## Release `ataskaita-2026-10-30` (19 files, 0.25 GB)

| File | MB | Used by | Category | Sure |
|---|---:|---|---|---|
| 01-orientation.pdf | 49.2 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 02-intro-to-data.pdf | 11.5 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 03-how-computers-work.pdf | 15.4 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 04-command-line-and-files.pdf | 11.8 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 05-python-foundations.pdf | 11.9 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 06-version-control.pdf | 15.2 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 07-python-for-data-and-numpy.pdf | 10.7 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 08-data-visualisation.pdf | 16.1 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 09-probability-and-statistics.pdf | 11.1 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 10-data-fitting.pdf | 12.2 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 11-the-perceptron.pdf | 11.7 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 12-pandas-and-data-cleaning.pdf | 10.4 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 13-reproducible-workflows.pdf | 11.2 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 14-concepts-of-data-analysis.pdf | 10.9 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 15-computing-infrastructure.pdf | 13.0 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| 16-machine-learning.pdf | 11.3 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| kalbetojo-pastabos.pdf | 1.0 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| pratybu-sasiuvinis.pdf | 13.8 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |
| savikontroles-klausimai.pdf | 0.4 | unlisted report page /ataskaita/ (noindex, not linked from landing or workbook) | report | high |

## Totals

| Release | Category | Files | GB |
|---|---|---:|---:|
| ataskaita-2026-10-30 | report | 19 | 0.249 |
| videos | comment | 1 | 0.021 |
| videos | draft | 1 | 0.619 |
| videos | live | 32 | 1.545 |
| videos | none | 16 | 1.115 |
| videos | parked | 3 | 0.042 |

- Used by the released decks (live): 32 files, **1.54 GB**.
- Draft copy only (/all/15-computing-infrastructure/): How_Computer_Memory_Works.mp4, **619.2 MB**.
- Report page only (/ataskaita/): 19 PDFs, **0.25 GB**.
- Used by anything on the site (live + draft + report): **2.41 GB**.
- Unused (parked + comment-only + nothing): 20 files, **1.18 GB**.
- Largest file used by a released deck: ff_zoom_master.mp4, 251.6 MB (01-orientation; under 512 MB).
- Over 512 MB: only How_Computer_Memory_Works.mp4 (619.2 MB = 591 MiB), used only by the draft deck 15. It is above the Cloudflare free-plan 512 MB per-file cache limit. Its excerpts GPU_Inside_GA102.mp4 and GPU_vs_CPU_Ship_Jet.mp4 exist; deck 15 still points at the full file.

## Notes

- ff_zoom_master.mp4 has `hq` set: the HQ copy plays from a local videos-hq/ folder in dev/offline only; the deployed site plays the release asset.
- CPU_vs_GPU_Demo.mp4 is used by live 09 and draft 15.
- The PDFs are named by the 30 Oct 2026 slugs; scripts/gen-review.mjs (REVIEW_TAG, PDF_OF, OLD_PDFS) writes the links, so all 19 are linked, including those of lectures parked since.
- The three cern_footage_2022_042_00{2,3,4}.mp4 are in parked/02_cut_slides.md; cern_footage_2022_042_001.mp4 is only in the manifest.
- If the drafts and the /ataskaita/ page are kept, the move is live + draft + report; if only released decks count, it is the live figure.
