# Phase 1 Unified Table & Audio Sample Audit

- **Prepared directory:** `/home/imdev/Documents/GitHub/ToNotes/technique/data/processed/clean`
- **Total clips checked:** 1822
- **Audio integrity issues (missing / silent / <50ms / wrong format):** **2**

## Acoustic Consistency per Technique × Source

Sanity check across datasets (e.g., plucked/bounced strokes should have higher crest factor / shorter duration than sustained `detache`).

| Technique | Source | Clips | Median Dur (s) | Min–Max Dur (s) | Median RMS (dBFS) | Median Crest (dB) |
|---|---|---:|---:|---|---:|---:|
| `detache` | `iowa` | 90 | 1.69 | 0.51–3.26 | -20.0 | 11.7 |
| `detache` | `philharmonia` | 941 | 0.70 | 0.12–5.58 | -20.0 | 10.9 |
| `detache` | `tinysol` | 284 | 6.49 | 0.16–9.18 | -29.2 | 11.1 |
| `detache` | `vsco2_ce` | 94 | 4.00 | 2.15–4.00 | -20.9 | 11.8 |
| `harmonics` | `philharmonia` | 55 | 0.96 | 0.46–2.84 | -25.0 | 10.0 |
| `legato` | `philharmonia` | 37 | 0.93 | 0.89–1.14 | -20.0 | 11.0 |
| `pizzicato` | `iowa` | 92 | 0.22 | 0.09–1.12 | -20.0 | 18.9 |
| `pizzicato` | `philharmonia` | 61 | 0.36 | 0.14–1.04 | -20.8 | 17.5 |
| `pizzicato` | `vsco2_ce` | 44 | 0.25 | 0.11–3.80 | -24.7 | 13.9 |
| `spiccato` | `philharmonia` | 36 | 0.74 | 0.63–0.95 | -22.1 | 15.8 |
| `spiccato` | `vsco2_ce` | 60 | 0.25 | 0.11–1.49 | -24.1 | 12.4 |
| `staccato` | `philharmonia` | 28 | 0.81 | 0.74–1.25 | -20.0 | 13.6 |

## Integrity Warnings (first 20)

- `audio/vsco2_ce/LLVln_Pizz_A3_p_RR1_961266d8c3_w00.wav` (vsco2_ce / pizzicato): dur=1.43s, rms=-60.4 dBFS
- `audio/vsco2_ce/LLVln_Pizz_A3_p_RR2_0733dff725_w00.wav` (vsco2_ce / pizzicato): dur=1.34s, rms=-60.2 dBFS

## Sample Clips for Listening Review

### `detache` — `iowa`

- `iowa/2012/Violin.arco.ff.sulG.D5.stereo.aif` (`D5`, `ff`, split=`train`, 1.64s, RMS -20.0 dBFS, crest 11.6 dB) → `data/processed/clean/audio/iowa/Violin.arco.ff.sulG.D5.stereo_277482836f_w00.wav`
- `iowa/2012/Violin.arco.ff.sulA.E6.stereo.aif` (`E6`, `ff`, split=`train`, 1.70s, RMS -20.0 dBFS, crest 14.5 dB) → `data/processed/clean/audio/iowa/Violin.arco.ff.sulA.E6.stereo_5525ec4db1_w00.wav`
- `iowa/2012/Violin.arco.ff.sulA.Ab6.stereo.aif` (`Ab6`, `ff`, split=`train`, 1.90s, RMS -20.0 dBFS, crest 10.6 dB) → `data/processed/clean/audio/iowa/Violin.arco.ff.sulA.Ab6.stereo_f2bc32b7ee_w00.wav`
- `iowa/2012/Violin.arco.ff.sulD.Db5.stereo.aif` (`Db5`, `ff`, split=`train`, 1.51s, RMS -20.0 dBFS, crest 9.7 dB) → `data/processed/clean/audio/iowa/Violin.arco.ff.sulD.Db5.stereo_c79d1daba4_w00.wav`
- `iowa/2012/Violin.arco.ff.sulD.C5.stereo.aif` (`C5`, `ff`, split=`train`, 1.39s, RMS -20.0 dBFS, crest 11.9 dB) → `data/processed/clean/audio/iowa/Violin.arco.ff.sulD.C5.stereo_0bb880ec72_w00.wav`

### `detache` — `philharmonia`

- `philharmonia/violin/violin_B6_15_forte_arco-normal.mp3` (`B6`, `f`, split=`train`, 1.58s, RMS -20.0 dBFS, crest 11.0 dB) → `data/processed/clean/audio/philharmonia/violin_B6_15_forte_arco-normal_83a97519e7_w00.wav`
- `philharmonia/violin/violin_As6_025_piano_arco-normal.mp3` (`A#6`, `p`, split=`train`, 0.28s, RMS -31.5 dBFS, crest 9.6 dB) → `data/processed/clean/audio/philharmonia/violin_As6_025_piano_arco-normal_0fd5828ad7_w00.wav`
- `philharmonia/violin/violin_G3_05_fortissimo_arco-normal.mp3` (`G3`, `ff`, split=`train`, 0.80s, RMS -20.0 dBFS, crest 15.7 dB) → `data/processed/clean/audio/philharmonia/violin_G3_05_fortissimo_arco-normal_7a6af716ff_w00.wav`
- `philharmonia/violin/violin_As4_05_piano_arco-normal.mp3` (`A#4`, `p`, split=`train`, 0.68s, RMS -21.1 dBFS, crest 10.2 dB) → `data/processed/clean/audio/philharmonia/violin_As4_05_piano_arco-normal_32852cc9b0_w00.wav`
- `philharmonia/violin/violin_Fs4_1_mezzo-piano_non-vibrato.mp3` (`F#4`, `mp`, split=`val`, 1.26s, RMS -20.0 dBFS, crest 9.1 dB) → `data/processed/clean/audio/philharmonia/violin_Fs4_1_mezzo-piano_non-vibrato_d5b1e11f4f_w00.wav`

### `detache` — `tinysol`

- `tinysol/Strings/Violin/ordinario/Vn-ord-C7-ff-1c-T30d.wav` (`C7`, `ff`, split=`train`, 6.51s, RMS -20.0 dBFS, crest 10.3 dB) → `data/processed/clean/audio/tinysol/Vn-ord-C7-ff-1c-T30d_ba85c6ef69_w00.wav`
- `tinysol/Strings/Violin/ordinario/Vn-ord-E5-pp-3c-N.wav` (`E5`, `pp`, split=`train`, 7.07s, RMS -42.2 dBFS, crest 13.0 dB) → `data/processed/clean/audio/tinysol/Vn-ord-E5-pp-3c-N_b991283427_w00.wav`
- `tinysol/Strings/Violin/ordinario/Vn-ord-A#4-ff-4c-N.wav` (`A#4`, `ff`, split=`val`, 6.59s, RMS -20.0 dBFS, crest 11.8 dB) → `data/processed/clean/audio/tinysol/Vn-ord-A#4-ff-4c-N_7084622e2f_w00.wav`
- `tinysol/Strings/Violin/ordinario/Vn-ord-F#4-pp-4c-N.wav` (`F#4`, `pp`, split=`val`, 0.70s, RMS -33.3 dBFS, crest 9.2 dB) → `data/processed/clean/audio/tinysol/Vn-ord-F#4-pp-4c-N_96f3c3ada5_w00.wav`
- `tinysol/Strings/Violin/ordinario/Vn-ord-F#4-pp-3c-N.wav` (`F#4`, `pp`, split=`train`, 7.92s, RMS -40.0 dBFS, crest 11.8 dB) → `data/processed/clean/audio/tinysol/Vn-ord-F#4-pp-3c-N_b9fc838d73_w00.wav`

### `detache` — `vsco2_ce`

- `vsco2_ce/Solo Violin/Arco Vib/LLVln_ArcoVib_A4_p.wav` (`A4`, `p`, split=`test_unseen_source`, 4.00s, RMS -25.6 dBFS, crest 12.5 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_ArcoVib_A4_p_28cc7d7304_w01.wav`
- `vsco2_ce/Solo Violin/Arco Vib/LLVln_ArcoVib_C4_f.wav` (`C4`, `f`, split=`test_unseen_source`, 4.00s, RMS -20.4 dBFS, crest 10.7 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_ArcoVib_C4_f_62874cd6ba_w02.wav`
- `vsco2_ce/Solo Violin/Arco Vib/LLVln_ArcoVib_C4_p.wav` (`C4`, `p`, split=`test_unseen_source`, 4.00s, RMS -20.7 dBFS, crest 9.6 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_ArcoVib_C4_p_af20dfab66_w01.wav`
- `vsco2_ce/Solo Violin/Arco Vib/LLVln_ArcoVib_E6_f.wav` (`E6`, `f`, split=`test_unseen_source`, 4.00s, RMS -20.2 dBFS, crest 13.2 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_ArcoVib_E6_f_e1842ed271_w02.wav`
- `vsco2_ce/Solo Violin/Arco Vib/LLVln_ArcoVib_G4_f.wav` (`G4`, `f`, split=`test_unseen_source`, 4.00s, RMS -19.9 dBFS, crest 10.9 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_ArcoVib_G4_f_3c33a0ea95_w01.wav`

### `harmonics` — `philharmonia`

- `philharmonia/violin/violin_A6_1_mezzo-forte_artificial-harmonic.mp3` (`A6`, `mf`, split=`train`, 0.92s, RMS -29.1 dBFS, crest 9.9 dB) → `data/processed/clean/audio/philharmonia/violin_A6_1_mezzo-forte_artificial-harmonic_2add0d07bf_w00.wav`
- `philharmonia/violin/violin_E7_1_mezzo-forte_natural-harmonic.mp3` (`E7`, `mf`, split=`train`, 1.78s, RMS -24.6 dBFS, crest 9.4 dB) → `data/processed/clean/audio/philharmonia/violin_E7_1_mezzo-forte_natural-harmonic_2b444f6fb9_w00.wav`
- `philharmonia/violin/violin_B6_1_mezzo-forte_natural-harmonic.mp3` (`B6`, `mf`, split=`train`, 0.90s, RMS -21.8 dBFS, crest 10.1 dB) → `data/processed/clean/audio/philharmonia/violin_B6_1_mezzo-forte_natural-harmonic_de8bda8c5a_w00.wav`
- `philharmonia/violin/violin_G6_1_mezzo-forte_artificial-harmonic.mp3` (`G6`, `mf`, split=`train`, 0.88s, RMS -25.6 dBFS, crest 8.3 dB) → `data/processed/clean/audio/philharmonia/violin_G6_1_mezzo-forte_artificial-harmonic_6513b6e6ac_w00.wav`
- `philharmonia/violin/violin_Fs6_1_mezzo-forte_natural-harmonic.mp3` (`F#6`, `mf`, split=`val`, 0.88s, RMS -23.7 dBFS, crest 6.2 dB) → `data/processed/clean/audio/philharmonia/violin_Fs6_1_mezzo-forte_natural-harmonic_a8239d92bf_w00.wav`

### `legato` — `philharmonia`

- `philharmonia/violin/violin_Gs4_phrase_mezzo-forte_arco-legato.mp3` (`G#4`, `mf`, split=`train`, 0.95s, RMS -20.0 dBFS, crest 7.2 dB) → `data/processed/clean/audio/philharmonia/violin_Gs4_phrase_mezzo-forte_arco-legato_70e8a125e9_w00.wav`
- `philharmonia/violin/violin_F5_phrase_mezzo-forte_arco-legato.mp3` (`F5`, `mf`, split=`train`, 0.89s, RMS -20.0 dBFS, crest 10.4 dB) → `data/processed/clean/audio/philharmonia/violin_F5_phrase_mezzo-forte_arco-legato_10a9114b66_w00.wav`
- `philharmonia/violin/violin_D4_phrase_mezzo-forte_arco-legato.mp3` (`D4`, `mf`, split=`val`, 0.97s, RMS -20.0 dBFS, crest 13.4 dB) → `data/processed/clean/audio/philharmonia/violin_D4_phrase_mezzo-forte_arco-legato_e86f3992fc_w00.wav`
- `philharmonia/violin/violin_Fs4_phrase_mezzo-piano_arco-legato.mp3` (`F#4`, `mp`, split=`train`, 0.93s, RMS -20.0 dBFS, crest 11.5 dB) → `data/processed/clean/audio/philharmonia/violin_Fs4_phrase_mezzo-piano_arco-legato_56d15e69c5_w00.wav`
- `philharmonia/violin/violin_Ds4_phrase_mezzo-forte_arco-legato.mp3` (`D#4`, `mf`, split=`train`, 0.91s, RMS -20.0 dBFS, crest 11.0 dB) → `data/processed/clean/audio/philharmonia/violin_Ds4_phrase_mezzo-forte_arco-legato_6b59a24590_w00.wav`

### `pizzicato` — `iowa`

- `iowa/2012/Violin.pizz.ff.sulA.A4.stereo.aif` (`A4`, `ff`, split=`train`, 0.87s, RMS -20.0 dBFS, crest 18.2 dB) → `data/processed/clean/audio/iowa/Violin.pizz.ff.sulA.A4.stereo_7ad39850fe_w00.wav`
- `iowa/2012/Violin.pizz.ff.sulA.G5.stereo.aif` (`G5`, `ff`, split=`train`, 0.31s, RMS -20.4 dBFS, crest 19.4 dB) → `data/processed/clean/audio/iowa/Violin.pizz.ff.sulA.G5.stereo_7e8a2c92fa_w00.wav`
- `iowa/2012/Violin.pizz.ff.sulG.G3.stereo.aif` (`G3`, `ff`, split=`train`, 0.88s, RMS -20.5 dBFS, crest 19.5 dB) → `data/processed/clean/audio/iowa/Violin.pizz.ff.sulG.G3.stereo_238083ffe3_w00.wav`
- `iowa/2012/Violin.pizz.ff.sulE.C7.stereo.aif` (`C7`, `ff`, split=`val`, 0.11s, RMS -21.0 dBFS, crest 20.0 dB) → `data/processed/clean/audio/iowa/Violin.pizz.ff.sulE.C7.stereo_7cf581853a_w00.wav`
- `iowa/2012/Violin.pizz.ff.sulD.Gb4.stereo.aif` (`Gb4`, `ff`, split=`val`, 0.78s, RMS -23.9 dBFS, crest 22.9 dB) → `data/processed/clean/audio/iowa/Violin.pizz.ff.sulD.Gb4.stereo_4723266c55_w00.wav`

### `pizzicato` — `philharmonia`

- `philharmonia/violin/violin_C6_025_mezzo-piano_pizz-normal.mp3` (`C6`, `mp`, split=`train`, 0.24s, RMS -20.0 dBFS, crest 15.4 dB) → `data/processed/clean/audio/philharmonia/violin_C6_025_mezzo-piano_pizz-normal_917f73a256_w00.wav`
- `philharmonia/violin/violin_B4_025_mezzo-forte_pizz-normal.mp3` (`B4`, `mf`, split=`train`, 0.32s, RMS -20.2 dBFS, crest 19.2 dB) → `data/processed/clean/audio/philharmonia/violin_B4_025_mezzo-forte_pizz-normal_0e2181ee70_w00.wav`
- `philharmonia/violin/violin_B5_025_piano_pizz-normal.mp3` (`B5`, `p`, split=`train`, 0.24s, RMS -27.2 dBFS, crest 16.4 dB) → `data/processed/clean/audio/philharmonia/violin_B5_025_piano_pizz-normal_9b4764d591_w00.wav`
- `philharmonia/violin/violin_G3_025_piano_pizz-normal.mp3` (`G3`, `p`, split=`val`, 0.26s, RMS -31.5 dBFS, crest 11.6 dB) → `data/processed/clean/audio/philharmonia/violin_G3_025_piano_pizz-normal_786f3424b3_w00.wav`
- `philharmonia/violin/violin_Cs4_025_mezzo-forte_pizz-normal.mp3` (`C#4`, `mf`, split=`train`, 0.36s, RMS -20.0 dBFS, crest 15.3 dB) → `data/processed/clean/audio/philharmonia/violin_Cs4_025_mezzo-forte_pizz-normal_46b7805cbf_w00.wav`

### `pizzicato` — `vsco2_ce`

- `vsco2_ce/Solo Violin/Pizz/LLVln_Pizz_A4_p_RR1.wav` (`A4`, `p`, split=`test_unseen_source`, 2.31s, RMS -51.6 dBFS, crest 27.1 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_Pizz_A4_p_RR1_56fca8503e_w00.wav`
- `vsco2_ce/Solo Violin/Pizz/LLVln_Pizz_A4_f_RR2.wav` (`A4`, `f`, split=`test_unseen_source`, 0.39s, RMS -22.3 dBFS, crest 17.6 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_Pizz_A4_f_RR2_3abb9bf778_w00.wav`
- `vsco2_ce/Solo Violin/Pizz/LLVln_Pizz_E4_f_RR2.wav` (`E4`, `f`, split=`test_unseen_source`, 0.45s, RMS -21.6 dBFS, crest 14.6 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_Pizz_E4_f_RR2_1e140e249a_w00.wav`
- `vsco2_ce/Solo Violin/Pizz/LLVln_Pizz_C7_f.wav` (`C7`, `f`, split=`test_unseen_source`, 0.13s, RMS -20.8 dBFS, crest 17.2 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_Pizz_C7_f_79533c0f16_w00.wav`
- `vsco2_ce/Solo Violin/Pizz/LLVln_Pizz_G4_p_RR1.wav` (`G4`, `p`, split=`test_unseen_source`, 0.25s, RMS -24.9 dBFS, crest 13.0 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_Pizz_G4_p_RR1_cb0e73d7af_w00.wav`

### `spiccato` — `philharmonia`

- `philharmonia/violin/violin_D4_phrase_forte_arco-spiccato.mp3` (`D4`, `f`, split=`train`, 0.75s, RMS -23.5 dBFS, crest 14.5 dB) → `data/processed/clean/audio/philharmonia/violin_D4_phrase_forte_arco-spiccato_96e1d8a711_w00.wav`
- `philharmonia/violin/violin_A4_phrase_mezzo-forte_arco-spiccato.mp3` (`A4`, `mf`, split=`train`, 0.87s, RMS -20.0 dBFS, crest 13.5 dB) → `data/processed/clean/audio/philharmonia/violin_A4_phrase_mezzo-forte_arco-spiccato_5783bcade4_w00.wav`
- `philharmonia/violin/violin_Fs5_phrase_forte_arco-spiccato.mp3` (`F#5`, `f`, split=`train`, 0.66s, RMS -25.3 dBFS, crest 18.6 dB) → `data/processed/clean/audio/philharmonia/violin_Fs5_phrase_forte_arco-spiccato_61cb8690f0_w00.wav`
- `philharmonia/violin/violin_Gs3_phrase_forte_arco-spiccato.mp3` (`G#3`, `f`, split=`train`, 0.89s, RMS -20.0 dBFS, crest 14.1 dB) → `data/processed/clean/audio/philharmonia/violin_Gs3_phrase_forte_arco-spiccato_efd025a7c1_w00.wav`
- `philharmonia/violin/violin_As5_phrase_forte_arco-spiccato.mp3` (`A#5`, `f`, split=`train`, 0.68s, RMS -23.2 dBFS, crest 15.7 dB) → `data/processed/clean/audio/philharmonia/violin_As5_phrase_forte_arco-spiccato_4201ee2931_w00.wav`

### `spiccato` — `vsco2_ce`

- `vsco2_ce/Solo Violin/spic/LLVln_spic_G5_v2_rr2.wav` (`G5`, `mf`, split=`test_unseen_source`, 0.25s, RMS -20.0 dBFS, crest 12.4 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_spic_G5_v2_rr2_8e2b452579_w00.wav`
- `vsco2_ce/Solo Violin/spic/LLVln_spic_C5_v1_rr1.wav` (`C5`, `p`, split=`test_unseen_source`, 0.25s, RMS -20.0 dBFS, crest 11.7 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_spic_C5_v1_rr1_e31aa54027_w00.wav`
- `vsco2_ce/Solo Violin/spic/LLVln_spic_A3_v1_rr2.wav` (`A3`, `p`, split=`test_unseen_source`, 0.17s, RMS -30.8 dBFS, crest 13.2 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_spic_A3_v1_rr2_5019fdcff2_w00.wav`
- `vsco2_ce/Solo Violin/spic/LLVln_spic_E3_v2_rr2.wav` (`E3`, `mf`, split=`test_unseen_source`, 0.37s, RMS -21.1 dBFS, crest 13.8 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_spic_E3_v2_rr2_fd5045f158_w00.wav`
- `vsco2_ce/Solo Violin/spic/LLVln_spic_C3_v2_rr1.wav` (`C3`, `mf`, split=`test_unseen_source`, 0.37s, RMS -20.0 dBFS, crest 13.2 dB) → `data/processed/clean/audio/vsco2_ce/LLVln_spic_C3_v2_rr1_3e843e300d_w00.wav`

### `staccato` — `philharmonia`

- `philharmonia/violin/violin_Gs4_phrase_forte_arco-staccato.mp3` (`G#4`, `f`, split=`train`, 0.87s, RMS -20.0 dBFS, crest 13.9 dB) → `data/processed/clean/audio/philharmonia/violin_Gs4_phrase_forte_arco-staccato_d52e01e05e_w00.wav`
- `philharmonia/violin/violin_Fs4_phrase_forte_arco-staccato.mp3` (`F#4`, `f`, split=`train`, 0.79s, RMS -20.0 dBFS, crest 12.0 dB) → `data/processed/clean/audio/philharmonia/violin_Fs4_phrase_forte_arco-staccato_cc5be29d24_w00.wav`
- `philharmonia/violin/violin_F5_phrase_forte_arco-staccato.mp3` (`F5`, `f`, split=`train`, 0.80s, RMS -20.0 dBFS, crest 13.4 dB) → `data/processed/clean/audio/philharmonia/violin_F5_phrase_forte_arco-staccato_58d4763550_w00.wav`
- `philharmonia/violin/violin_Gs5_phrase_forte_arco-staccato.mp3` (`G#5`, `f`, split=`train`, 0.74s, RMS -20.0 dBFS, crest 11.8 dB) → `data/processed/clean/audio/philharmonia/violin_Gs5_phrase_forte_arco-staccato_5e730a4acf_w00.wav`
- `philharmonia/violin/violin_D4_phrase_forte_arco-staccato.mp3` (`D4`, `f`, split=`val`, 0.83s, RMS -20.0 dBFS, crest 13.7 dB) → `data/processed/clean/audio/philharmonia/violin_D4_phrase_forte_arco-staccato_e0d31e81a2_w00.wav`
