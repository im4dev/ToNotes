#!/usr/bin/env node
// Benchmark con grabaciones reales del University of Iowa MIS (theremin.music.uiowa.edu/MIS.html).
// Cada archivo es una escala cromática (p. ej. "Flute.vib.mf.C6B6.aiff" = C6..B6) o una nota suelta
// ("Piano.mf.C4.aiff"). Compara las notas detectadas contra la escala esperada.
// Uso: node bench/iowa.js <carpeta-con-aiff> [--instrumento general]

import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createNoteEngine, INSTRUMENT_PRESETS, noteFromMidi } from '../src/index.js';

const dir = process.argv[2];
const presetName = process.argv.includes('--instrumento') ? process.argv[process.argv.indexOf('--instrumento') + 1] : 'general';
if (!dir) { console.error('Uso: node bench/iowa.js <carpeta> [--instrumento general]'); process.exit(1); }
const preset = INSTRUMENT_PRESETS[presetName];

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const toMidi = (s) => {
  const m = /^([A-G])(b|#)?(\d)$/.exec(s);
  return (Number(m[3]) + 1) * 12 + PC[m[1]] + (m[2] === 'b' ? -1 : m[2] === '#' ? 1 : 0);
};

function expectedFrom(file) {
  const tokens = file.replace(/\.(aiff?|wav)$/i, '').split('.');
  for (const t of tokens.reverse()) {
    const m = /^\s*([A-G]b?\d)([A-G]b?\d)?$/.exec(t);
    if (m) {
      const a = toMidi(m[1]), b = m[2] ? toMidi(m[2]) : a;
      return Array.from({ length: b - a + 1 }, (_, i) => a + i);
    }
  }
  return null;
}

function decode(file, sr) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength / 4);
}

// Alineación por subsecuencia común más larga: cuántas notas esperadas aparecen en orden.
function lcs(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  }
  return dp[a.length][b.length];
}

const SR = 44100;
let totalExpected = 0, totalHit = 0, totalExtra = 0;
console.log(`preset: ${preset.label} (${preset.minFreq}-${preset.maxFreq} Hz)\n`);
for (const file of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isFile() && /\.(aiff?|wav)$/i.test(d.name)).map((d) => d.name).sort()) {
  const expected = expectedFrom(file);
  if (!expected) continue;
  const engine = createNoteEngine({ sampleRate: SR, minFreq: preset.minFreq, maxFreq: preset.maxFreq });
  const audio = decode(join(dir, file), SR);
  const events = [];
  for (let i = 0; i < audio.length; i += 2048) events.push(...engine.push(audio.subarray(i, i + 2048)).events);
  events.push(...engine.flush());
  // Ignoramos fragmentos de menos de 60 ms (ruidos de ataque / resonancias muy cortas).
  const notes = events.filter((e) => e.type === 'noteoff' && e.duration >= 0.06);
  const got = notes.map((n) => n.midi);
  const hit = lcs(expected, got);
  totalExpected += expected.length; totalHit += hit; totalExtra += got.length - hit;
  const label = (m) => noteFromMidi(m).label;
  const ok = hit === expected.length && got.length === hit;
  console.log(`${ok ? '✔' : '✖'} ${file.padEnd(36)} ${String(hit).padStart(2)}/${expected.length} correctas, ${got.length - hit} extra`);
  if (!ok) console.log(`    esperado: ${expected.map(label).join(' ')}\n    detectado: ${notes.map((n) => `${n.label}(${n.duration.toFixed(2)}s)`).join(' ')}`);
}
console.log(`\nTOTAL: ${totalHit}/${totalExpected} notas correctas (${((100 * totalHit) / totalExpected).toFixed(1)}%), ${totalExtra} detecciones extra`);
