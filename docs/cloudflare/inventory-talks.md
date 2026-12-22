# cern_outreach_talks release assets: what the live decks use

Inventory of 23 Dec 2026, read-only. A file counts as used when its name is in the built JavaScript of the talk's live page
(https://mindaugassarpis.github.io/cern_outreach_talks/<talk>/, every lazy chunk followed), or when it is a stage plate
(`NN-plate.mp4`, `generated = true` in the talk's manifest: the stage computes these names at run time). Built JS also
carries HTML comments, so a name only mentioned in a comment counts as used here: the list of unused files errs on the
side of keeping. Nothing was deleted.

| Talk | Release | used files | used MB | unused files | unused MB |
|---|---|--:|--:|--:|--:|
| 2026_00_00_MasterTalk | videos-2026-00-00-mastertalk | 46 | 1009 | 17 | 691 |
| 2026_04_28_editAI | videos-2026-04-28-editai | 15 | 256 | 0 | 0 |
| 2026_05_11_Sceptics | videos-2026-05-11-sceptics | 2 | 1 | 0 | 0 |
| 2026_07_18_Yaga | videos-2026-07-18-yaga | 1 | 390 | 0 | 0 |
| 2026_09_10_WorldOfParticles | videos-2026-09-10-worldofparticles | 2 | 306 | 0 | 0 |
| 2026_10_21_OpenData | videos-2026-10-00-opendata | 2 | 35 | 0 | 0 |
| 2026_10_23_Innoday | videos-2026-10-00-innoday | 27 | 707 | 0 | 0 |
| 2026_10_26_UzsikraukKarjerai | videos-2026-10-26-uzsikraukkarjerai | 15 | 209 | 0 | 0 |
| 2026_11_18_Tokyo | videos-2026-11-18-tokyo | 18 | 351 | 5 | 150 |
| 2026_12_02_LDFK | videos-2026-12-00-ldfk | 7 | 231 | 3 | 55 |
| 2026_12_02_Licejus | videos-2026-12-02-licejus | 30 | 793 | 27 | 577 |
| 2026_12_10_SmartTechCERN | videos-2026-12-10-smarttechcern | 6 | 187 | 0 | 0 |
| 2026_12_21_LPPM | videos-2026-12-21-lppm | 19 | 385 | 6 | 158 |
| **all** | | | **4861** | | **1631** |

The shared library (release `videos-shared` of slidev-videos, a public repo): the live decks play 39 of its 51 files, 1462 MB of 1805 MB.

Talk 2026_12_00_LDFK has no page and no release; 2026_09_15_Startertalk has no release of its own (its clips are not in the built JS by name).

## Unused (listed only; delete nothing without the owner)

| Talk | File | MB |
|---|---|--:|
| 2026_00_00_MasterTalk | 04-plate.mp4 | 0.1 |
| 2026_00_00_MasterTalk | 11-plate.mp4 | 17.2 |
| 2026_00_00_MasterTalk | 16-plate.mp4 | 0.1 |
| 2026_00_00_MasterTalk | act1_mars_curiosity.mp4 | 24.8 |
| 2026_00_00_MasterTalk | act1_webb_cliffs.mp4 | 37.1 |
| 2026_00_00_MasterTalk | act1_zoom_1_earth.mp4 | 69.8 |
| 2026_00_00_MasterTalk | act1_zoom_2_sun.mp4 | 16.5 |
| 2026_00_00_MasterTalk | act1_zoom_3_stars.mp4 | 67.3 |
| 2026_00_00_MasterTalk | act1_zoom_4_galaxy.mp4 | 44.9 |
| 2026_00_00_MasterTalk | act1_zoom_5_web.mp4 | 44.9 |
| 2026_00_00_MasterTalk | act2_atoms_voyage.mp4 | 95.0 |
| 2026_00_00_MasterTalk | act2_dive_atoms.mp4 | 30.2 |
| 2026_00_00_MasterTalk | act2_dive_atoms_clean.mp4 | 32.2 |
| 2026_00_00_MasterTalk | act3_way_in_vac.mp4 | 71.2 |
| 2026_00_00_MasterTalk | mt_close.mp4 | 71.9 |
| 2026_00_00_MasterTalk | mt_close_loop.mp4 | 23.4 |
| 2026_00_00_MasterTalk | mt_close_thanks.mp4 | 44.5 |
| 2026_11_18_Tokyo | data2019.mp4 | 42.5 |
| 2026_11_18_Tokyo | finale.mp4 | 55.9 |
| 2026_11_18_Tokyo | globe.mp4 | 22.6 |
| 2026_11_18_Tokyo | vilnius_back.mp4 | 11.3 |
| 2026_11_18_Tokyo | vilnius_out.mp4 | 17.4 |
| 2026_12_02_LDFK | lhcb_to_fcc.mp4 | 33.5 |
| 2026_12_02_LDFK | lis_in_lhcb.mp4 | 19.3 |
| 2026_12_02_LDFK | pc_forms_loop.mp4 | 2.6 |
| 2026_12_02_Licejus | 04-plate.mp4 | 11.3 |
| 2026_12_02_Licejus | 10-plate.mp4 | 5.2 |
| 2026_12_02_Licejus | 15-plate.mp4 | 0.1 |
| 2026_12_02_Licejus | 19-plate.mp4 | 3.2 |
| 2026_12_02_Licejus | close.mp4 | 79.2 |
| 2026_12_02_Licejus | close2.mp4 | 59.5 |
| 2026_12_02_Licejus | close5.mp4 | 61.4 |
| 2026_12_02_Licejus | close_thanks.mp4 | 6.7 |
| 2026_12_02_Licejus | close_thanks2.mp4 | 6.4 |
| 2026_12_02_Licejus | close_thanks3.mp4 | 6.5 |
| 2026_12_02_Licejus | close_thanks4.mp4 | 44.0 |
| 2026_12_02_Licejus | close_thanks5.mp4 | 44.0 |
| 2026_12_02_Licejus | data2019d.mp4 | 39.7 |
| 2026_12_02_Licejus | licejus_zoom.mp4 | 59.1 |
| 2026_12_02_Licejus | route_0.mp4 | 6.1 |
| 2026_12_02_Licejus | route_1.mp4 | 3.8 |
| 2026_12_02_Licejus | route_2.mp4 | 4.4 |
| 2026_12_02_Licejus | route_3.mp4 | 4.3 |
| 2026_12_02_Licejus | route_4.mp4 | 4.2 |
| 2026_12_02_Licejus | route_5.mp4 | 4.5 |
| 2026_12_02_Licejus | route_6.mp4 | 11.9 |
| 2026_12_02_Licejus | route_dive.mp4 | 8.0 |
| 2026_12_02_Licejus | route_end.mp4 | 4.0 |
| 2026_12_02_Licejus | route_jumps.mp4 | 30.6 |
| 2026_12_02_Licejus | route_quick.mp4 | 6.2 |
| 2026_12_02_Licejus | vilnius_out.mp4 | 17.4 |
| 2026_12_02_Licejus | vilnius_zoom.mp4 | 45.2 |
| 2026_12_21_LPPM | 03-plate.mp4 | 0.1 |
| 2026_12_21_LPPM | 14-plate.mp4 | 14.9 |
| 2026_12_21_LPPM | 16-plate.mp4 | 8.7 |
| 2026_12_21_LPPM | lhcb_to_fcc3.mp4 | 38.3 |
| 2026_12_21_LPPM | lhcb_to_fcc4.mp4 | 45.3 |
| 2026_12_21_LPPM | lhcb_to_fcc5.mp4 | 50.3 |

## Shared library files no live deck names

| File | MB |
|---|--:|
| atlas_video_2021_001_001.mp4 | 21.7 |
| atlas_video_2023_013_001.mp4 | 9.8 |
| cern_footage_2022_013_001_tunnel_cut.mp4 | 10.7 |
| cern_footage_2024_006_012.mp4 | 2.5 |
| cern_video_2015_024_001.mp4 | 85.5 |
| cern_video_2019_050_008_dipole.mp4 | 1.8 |
| cms.mp4 | 10.0 |
| lis.json | 0.0 |
| lis_last.depth.png | 0.0 |
| lis_last.jpg | 0.1 |
| sdss_universe_zoom.mp4 | 19.5 |
| skylapse.mp4 | 181.4 |
