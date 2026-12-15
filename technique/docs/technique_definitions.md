# Violin Playing Technique Definitions (Phase 1)

Canonical multi-label definitions used across all dataset mappings and manual audits.
Labels are **multi-label** (semicolon-separated in `manifest.csv`, e.g. `legato;harmonics`).

> **Rule for `detache` (normal bowed):** Apply `detache` when the note/segment is bowed with standard articulation and no overriding special articulation (`spiccato`, `staccato`) or plucked sound (`pizzicato`). A clip can still combine `legato` with `harmonics`, or `spiccato` with `harmonics`, etc.

---

## Candidate Techniques

### 1. `detache` (Détaché / normal bowed)
- **Definition:** Smooth, separate bow strokes with continuous hair contact on the string and no pronounced silence or bounce between notes. Serves as the standard ordinary (*ordinario* / *arco*) bowed sound.
- **Acoustic cues:** Sustained harmonic spectrum with steady bow-friction noise, moderate attack time (~20–60 ms), energy maintained until note release.
- **Multi-label notes:** Mutually exclusive with `pizzicato` on the same note; co-occurs with `harmonics` only if bowed ordinario on a harmonic node (usually labeled `harmonics` alone or `detache;harmonics` — see canonical mapping in `config/techniques.json`).
- **Reference audio examples (verified in `data/sample_audit.md`):**
  - `iowa`: `iowa/2012/Violin.arco.ff.sulG.D5.stereo.aif`, `iowa/2012/Violin.arco.ff.sulD.C5.stereo.aif`
  - `philharmonia`: `philharmonia/violin/violin_B6_15_forte_arco-normal.mp3`, `philharmonia/violin/violin_G3_05_fortissimo_arco-normal.mp3`
  - `tinysol`: `tinysol/Strings/Violin/ordinario/Vn-ord-A4-mf-2c-N.wav`
  - `vsco2_ce`: `vsco2_ce/Solo Violin/Arco Vib/LLVln_ArcoVib_A4_f.wav`

### 2. `legato` *(Phase 1: handled by `ToNotes` JS engine; Phase 2: ML bow-change model)*
- **Definition:** Two or more consecutive pitches joined smoothly in a single bow stroke without audible break, re-articulation, or bow bounce between them.
- **Acoustic cues:** Continuous RMS energy across pitch transitions, minimal transient spike at pitch change, smooth phase/formant continuity.
- **Phase 1 architecture decision:** Because `legato` is a **between-note transition** rather than an isolated-note timbre, no commercially licensed single-note dataset covers it. In Phase 1, `legato` is detected by the deterministic `ToNotes` note tracker (`src/tracker.js` emitting `cause: 'legato'` + `src/metrics.js` attack/IOI metrics), while the Phase 1 ML classifier focuses on the 5 timbral/bow-stroke classes (`detache`, `pizzicato`, `spiccato`, `staccato`, `harmonics`). Real `legato` vs. smooth `detache` recordings will be added in Phase 2 to train an ML bow-change head.
- **Multi-label notes:** Can co-occur with `harmonics` in continuous phrases.

### 3. `pizzicato`
- **Definition:** String plucked with a finger (right or left hand) instead of bowed, producing a percussive attack followed by rapid exponential decay.
- **Acoustic cues:** Very fast broadband onset (<10 ms), sharp decay with fast loss of high-frequency partials, no sustained bow noise.
- **Multi-label notes:** Mutually exclusive with bowed articulations (`detache`, `legato`, `spiccato`, `staccato`) on a single note; may co-occur within a 2–10 s clip if the violinist switches technique mid-window.
- **Reference audio examples (verified in `data/sample_audit.md`):**
  - `iowa`: `iowa/2012/Violin.pizz.ff.sulG.G3.stereo.aif`
  - `philharmonia`: `philharmonia/violin/violin_A4_025_forte_pizz-normal.mp3`
  - `vsco2_ce`: `vsco2_ce/Solo Violin/Pizz/LLVln_Pizz_A4_f_RR1.wav`

### 4. `harmonics` (Natural and artificial)
- **Definition:** Pure, flute-like high-pitched tone produced by lightly touching a nodal point on the string (natural harmonic) or stopping a pitch while lightly touching a node a fourth/fifth above (artificial harmonic).
- **Acoustic cues:** Sparse, whistle-like overtone structure (suppressed lower partials), airy bow-contact hiss, narrow spectral bandwidth compared to stopped arco notes at the same pitch.
- **Multi-label notes:** Can co-occur with `legato`, `spiccato`, or `staccato` in phrase datasets (`viotech120`).
- **Reference audio examples (verified in `data/sample_audit.md`):**
  - `philharmonia`: `philharmonia/violin/violin_A5_1_piano_natural-harmonic.mp3`, `philharmonia/violin/violin_D6_1_mezzo-forte_artificial-harmonic.mp3`

### 5. `spiccato`
- **Definition:** Off-the-string bouncing bow stroke where the bow drops onto and rebounds from the string for each note, creating short, crisp, resonant notes with audible bounce noise.
- **Acoustic cues:** Short note duration (~40–150 ms) separated by brief air gaps, percussive wood/hair impact transient at onset, bright ringing decay while the string vibrates freely after bow rebound.
- **Multi-label notes:** Often confused with `staccato` (on-the-string) and fast `detache`. Can co-occur with `harmonics`.
- **Reference audio examples (verified in `data/sample_audit.md`):**
  - `philharmonia`: `philharmonia/violin/violin_A3_phrase_forte_arco-spiccato.mp3`
  - `vsco2_ce`: `vsco2_ce/Solo Violin/spic/LLVln_spic_A4_v2_rr1.wav`

### 6. `staccato`
- **Definition:** Short, clearly separated notes played **on the string** (bow stops on the string between strokes, damping the resonance cleanly before the next attack).
- **Acoustic cues:** Crisp bite/consonant at onset, shortened duration with abrupt damped release (less open ringing tail than `spiccato`), clear silence between successive notes.
- **Multi-label notes:** Phase 1 status depends on example count and license clearance (`viotech120` contains ~3,264 staccato notes, but its audio license is unverified for commercial use). If no commercially cleared source has sufficient examples, defer to Phase 2.
- **Reference audio examples (to audit):**
  - `orchidea`: `Vn-stacc-*` (verify availability in violin subset)
  - `viotech120`: `articulation == "staccato"`

---

## Audit Protocol Before Closing Phase 1 Labels

1. Listen to at least **10 random segments per technique per source** after running `scripts/build_manifest.py`.
2. Verify that single-note clips (`iowa`, `good_sounds`, `orchidea`) and phrase windows (`viotech120`) agree with the definitions above.
3. Log any ambiguous mappings or dropped sub-techniques (e.g., `col legno`, `sul ponticello`, `tremolo`, `bartok pizz`) in `config/techniques.json`.
