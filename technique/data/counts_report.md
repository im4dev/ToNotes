# Phase 1 Example Count & Source Audit

- **Total segments:** 1752
- **Total audio duration:** 4467.0 s (74.5 min)
- **Sources present:** iowa, philharmonia, tinysol, vsco2_ce
- **Minimum segments threshold:** 50

## Counts per Technique × Source

| Technique | iowa | philharmonia | tinysol | vsco2_ce | Total | Duration (s) | Status |
|---|---:|---:|---:|---:|---:|---:|---|
| `detache` | 90 | 935 | 284 | 30 | **1339** | 3986.1 | `phase1_ready` |
| `pizzicato` | 92 | 61 | 0 | 44 | **197** | 224.1 | `phase1_ready` |
| `harmonics` | 0 | 55 | 0 | 0 | **55** | 87.7 | `phase1_single_source_risk` |
| `spiccato` | 0 | 36 | 0 | 60 | **96** | 108.1 | `phase1_ready` |
| `staccato` | 0 | 28 | 0 | 0 | **28** | 24.9 | `defer_to_phase2` |
| `legato` | 0 | 37 | 0 | 0 | **37** | 36.1 | `defer_to_phase2` |

## Multi-label Combinations

| Combination | Segments |
|---|---:|
| `detache` | 1339 |
| `pizzicato` | 197 |
| `spiccato` | 96 |
| `harmonics` | 55 |
| `legato` | 37 |
| `staccato` | 28 |

## Phase 1 Decision Summary

- **Enough data for Phase 1 trial/baseline:** detache, pizzicato, harmonics, spiccato
- **Single-source risk (verify cross-dataset generalization):** harmonics
- **Defer to Phase 2 (insufficient data):** staccato, legato
