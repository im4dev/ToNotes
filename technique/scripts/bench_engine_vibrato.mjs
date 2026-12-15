#!/usr/bin/env node
// Benchmark ToNotes JS engine's DSP vibrato detector (src/metrics.js) on real
// labeled violin samples from Philharmonia (molto-vibrato, non-vibrato) and
// VSCO 2 CE (Arco Vib).
//
// Usage:
//   node technique/scripts/bench_engine_vibrato.mjs [--verbose]

import { spawnSync } from 'node:child_process';
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createNoteEngine, INSTRUMENT_PRESETS } from '../../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RAW_DIR = join(__dirname, '..', 'data', 'raw');
const VERBOSE = process.argv.includes('--verbose');
const SR = 48000;

function decode(file, sr) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], {
    maxBuffer: 1 << 28,
  });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength / 4);
}

function collectSamples() {
  const samples = [];
  const philDir = join(RAW_DIR, 'philharmonia', 'violin');
  if (existsSync(philDir)) {
    for (const name of readdirSync(philDir).sort()) {
      const low = name.toLowerCase();
      if (low.includes('molto-vibrato')) {
        samples.push({ source: 'philharmonia_molto', file: join(philDir, name), name, expected: true });
      } else if (low.includes('non-vibrato')) {
        samples.push({ source: 'philharmonia_nonvib', file: join(philDir, name), name, expected: false });
      }
    }
  }
  const vscoDir = join(RAW_DIR, 'vsco2_ce', 'Solo Violin', 'Arco Vib');
  if (existsSync(vscoDir)) {
    for (const name of readdirSync(vscoDir).sort()) {
      if (name.toLowerCase().endsWith('.wav')) {
        samples.push({ source: 'vsco2_arco_vib', file: join(vscoDir, name), name, expected: true });
      }
    }
  }
  return samples;
}

function analyzeClip(file) {
  const audio = decode(file, SR);
  const engine = createNoteEngine({ sampleRate: SR, ...INSTRUMENT_PRESETS.violin });
  const events = [];
  for (let i = 0; i < audio.length; i += 2048) {
    events.push(...engine.push(audio.subarray(i, i + 2048)).events);
  }
  events.push(...engine.flush());
  const notes = events.filter((e) => e.type === 'noteoff');
  // Main sustained note (longest detected note in the isolated clip)
  const main = notes.reduce((best, n) => (!best || n.duration > best.duration ? n : best), null);
  const anyVib = notes.some((n) => n.metrics?.vibrato?.present);
  return {
    audioDur: audio.length / SR,
    noteCount: notes.length,
    mainNote: main,
    predicted: Boolean(main?.metrics?.vibrato?.present || anyVib),
  };
}

const samples = collectSamples();
if (samples.length === 0) {
  console.error('No vibrato / non-vibrato samples found under technique/data/raw/');
  process.exit(1);
}

let tp = 0, fp = 0, tn = 0, fn = 0;
const bySource = new Map();
const errors = [];
const vibRates = [];
const vibDepths = [];

for (const s of samples) {
  const res = analyzeClip(s.file);
  const ok = res.predicted === s.expected;
  if (s.expected && res.predicted) tp++;
  else if (!s.expected && res.predicted) fp++;
  else if (!s.expected && !res.predicted) tn++;
  else fn++;

  if (!bySource.has(s.source)) bySource.set(s.source, { hit: 0, total: 0, expected: s.expected });
  const st = bySource.get(s.source);
  st.total++;
  if (ok) st.hit++;

  const v = res.mainNote?.metrics?.vibrato;
  if (v?.present) {
    vibRates.push(v.rateHz);
    vibDepths.push(v.depthCents);
  }

  if (!ok || VERBOSE) {
    const info = res.mainNote
      ? `${res.mainNote.label} dur=${res.mainNote.duration.toFixed(2)}s notes=${res.noteCount} vib=${v.present} rate=${v.rateHz}Hz depth=${v.depthCents}c stab=${res.mainNote.metrics.stabilityCents}c`
      : `NO_NOTE (audio=${res.audioDur.toFixed(2)}s)`;
    const line = `${ok ? '✔' : '✖'} [${s.source}] ${s.name} -> exp=${s.expected} got=${res.predicted} | ${info}`;
    if (!ok) errors.push(line);
    if (VERBOSE) console.log(line);
  }
}

const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
const acc = (tp + tn) / samples.length;
const median = (arr) => {
  if (!arr.length) return 0;
  const a = [...arr].sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
};

console.log(`=== ToNotes Engine Vibrato Benchmark (${samples.length} real violin clips) ===\n`);
for (const [src, st] of bySource) {
  console.log(`  ${src.padEnd(22)} ${st.hit}/${st.total} (${((100 * st.hit) / st.total).toFixed(1)}%) [expected=${st.expected}]`);
}
console.log(`\nConfusion: TP=${tp}  FP=${fp}  TN=${tn}  FN=${fn}`);
console.log(`Accuracy:  ${(100 * acc).toFixed(1)}%`);
console.log(`Precision: ${(100 * prec).toFixed(1)}%  |  Recall: ${(100 * rec).toFixed(1)}%  |  F1: ${(100 * f1).toFixed(1)}%`);
console.log(`Detected vibrato median: rate=${median(vibRates)} Hz, depth=${median(vibDepths)} cents`);

if (errors.length && !VERBOSE) {
  console.log(`\nMisclassified (${errors.length}):`);
  for (const line of errors) console.log('  ' + line);
}
