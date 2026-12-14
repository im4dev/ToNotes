#!/usr/bin/env node
// Benchmark con una grabación real + su transcripción de referencia (bench/referencia.py).
//
// Mide:
//  1. Coincidencia: qué notas de la referencia detecta el motor, alineadas en el tiempo.
//  2. Estabilidad: el mismo audio con desfases de milisegundos y distintos volúmenes
//     (como al reproducirlo varias veces por un parlante). Una nota que se detecta en unas
//     pasadas y en otras no indica que el motor está al borde de un umbral.
//  3. Parlante + micrófono simulados: banda limitada, saturación leve, sala y ruido.
//
// Uso: node bench/real.js grabacion.wav referencia.json [--instrumento violin] [--verbose]

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createNoteEngine, INSTRUMENT_PRESETS, noteFromMidi } from '../src/index.js';

const SR = 48000;

function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.byteLength));
}

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Parlante de celular + sala + micrófono: pasa-banda ~200 Hz–7 kHz, saturación, eco, ruido. */
export function speakerSim(sig, seed = 1) {
  const rand = rng(seed);
  const out = new Float32Array(sig.length);
  // pasa-altos y pasa-bajos de un polo
  const hpA = Math.exp(-2 * Math.PI * 200 / SR), lpA = Math.exp(-2 * Math.PI * 7000 / SR);
  let hpY = 0, hpX = 0, lp = 0;
  for (let i = 0; i < sig.length; i++) {
    hpY = hpA * (hpY + sig[i] - hpX); hpX = sig[i];
    lp = (1 - lpA) * hpY + lpA * lp;
    out[i] = Math.tanh(lp * 2.5) / 2.5; // saturación suave del parlante
  }
  // sala: reflexiones dispersas que decaen (RT60 ≈ 0.5 s)
  const wet = new Float32Array(out.length);
  for (let k = 0; k < 300; k++) {
    const d = Math.round(SR * (0.006 + rand() * 0.5));
    const g = 0.5 * Math.exp((-6.9 * d) / (0.5 * SR)) * (rand() * 2 - 1) / Math.sqrt(300) * 4;
    for (let i = d; i < out.length; i++) wet[i] += g * out[i - d];
  }
  for (let i = 0; i < out.length; i++) out[i] += wet[i] + 0.003 * (rand() * 2 - 1);
  return out;
}

function detect(sig, preset, { offset = 0, gain = 1, chunk = 1024 } = {}, engineOpts = {}) {
  const engine = createNoteEngine({ sampleRate: SR, minFreq: preset.minFreq, maxFreq: preset.maxFreq, ...engineOpts });
  const pad = new Float32Array(offset + sig.length);
  for (let i = 0; i < sig.length; i++) pad[offset + i] = sig[i] * gain;
  const events = [];
  for (let i = 0; i < pad.length; i += chunk) events.push(...engine.push(pad.subarray(i, i + chunk)).events);
  events.push(...engine.flush());
  const shift = offset / SR;
  return events.filter((e) => e.type === 'noteoff').map((e) => ({ midi: e.midi, start: e.start - shift, end: e.start - shift + e.duration }));
}

/**
 * Una nota de referencia cuenta como detectada si hay una nota del motor con la misma altura
 * que se solapa con ella al menos el 30 % de la más corta. Devuelve, por nota de referencia,
 * 'ok' | 'octava' (misma nota, otra octava) | 'falta'; y cuántas notas del motor sobran.
 */
export function match(ref, got) {
  const used = new Set();
  const overlap = (a, b) => Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
  const result = ref.map((r) => {
    let best = -1, kind = 'falta', bestOv = 0;
    got.forEach((g, j) => {
      if (used.has(j)) return;
      const ov = overlap(r, g);
      if (ov < 0.3 * Math.min(r.end - r.start, g.end - g.start)) return;
      const k = g.midi === r.midi ? 'ok' : (g.midi - r.midi) % 12 === 0 ? 'octava' : null;
      if (!k) return;
      if ((k === 'ok' && kind !== 'ok') || (k === kind && ov > bestOv)) { best = j; kind = k; bestOv = ov; }
    });
    if (best >= 0) used.add(best);
    return kind;
  });
  return { result, extra: got.length - used.size };
}

export function runReal({ audio, ref, preset, engineOpts = {}, verbose = false, quiet = false }) {
  const runs = [
    ...[0, 97, 211, 333, 401].map((offset) => ({ name: `desfase ${(offset / SR * 1000).toFixed(1)} ms`, sig: audio, offset })),
    { name: 'volumen −12 dB', sig: audio, gain: 0.25 },
    { name: 'volumen +6 dB', sig: audio, gain: 2 },
  ];
  const sims = [1, 2, 3].map((seed) => speakerSim(audio, seed));
  sims.forEach((s, i) => runs.push(...[0, 173].map((offset) => ({ name: `parlante #${i + 1} desfase ${(offset / SR * 1000).toFixed(1)} ms`, sig: s, offset }))));

  const perNote = ref.map(() => 0);
  const lines = [];
  let totalOk = 0, totalOct = 0, totalExtra = 0, cleanOk = 0, speakerOk = 0, speakerRuns = 0;
  for (const run of runs) {
    const got = detect(run.sig, preset, run, engineOpts);
    const { result, extra } = match(ref, got);
    const ok = result.filter((k) => k === 'ok').length;
    const oct = result.filter((k) => k === 'octava').length;
    result.forEach((k, i) => { if (k === 'ok') perNote[i]++; });
    totalOk += ok; totalOct += oct; totalExtra += extra;
    if (run.name.startsWith('parlante')) { speakerOk += ok; speakerRuns++; } else cleanOk += ok;
    lines.push(`  ${run.name.padEnd(30)} ${String(ok).padStart(3)}/${ref.length}  (${(100 * ok / ref.length).toFixed(0)}%)  octava ${oct}  sobran ${extra}`);
  }
  const always = perNote.filter((c) => c === runs.length).length;
  const never = perNote.filter((c) => c === 0).length;
  const flaky = ref.length - always - never;
  if (!quiet) {
    console.log(lines.join('\n'));
    console.log(`\nCoincidencia media: ${(100 * totalOk / (ref.length * runs.length)).toFixed(1)}%  ` +
      `(directo ${(100 * cleanOk / (ref.length * (runs.length - speakerRuns))).toFixed(1)}%, parlante ${(100 * speakerOk / (ref.length * speakerRuns)).toFixed(1)}%)`);
    console.log(`Estabilidad: ${always} notas siempre, ${never} nunca, ${flaky} a veces sí / a veces no`);
    if (verbose) {
      console.log('\nNotas inestables (detectadas en k de ' + runs.length + ' pasadas):');
      ref.forEach((r, i) => {
        if (perNote[i] > 0 && perNote[i] < runs.length) console.log(`  ${r.start.toFixed(2)}s ${noteFromMidi(r.midi).label.padEnd(4)} ${((r.end - r.start) * 1000).toFixed(0).padStart(4)} ms  ${perNote[i]}/${runs.length}`);
      });
    }
  }
  return { score: totalOk / (ref.length * runs.length), flaky, never, always, extra: totalExtra / runs.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { instrumento: { type: 'string', default: 'violin' }, verbose: { type: 'boolean', default: false } },
  });
  if (positionals.length !== 2) {
    console.error('Uso: node bench/real.js grabacion.wav referencia.json [--instrumento violin] [--verbose]');
    process.exit(1);
  }
  const preset = INSTRUMENT_PRESETS[values.instrumento];
  const ref = JSON.parse(readFileSync(positionals[1], 'utf8')).notes;
  console.log(`${ref.length} notas de referencia · preset ${preset.label}\n`);
  runReal({ audio: decode(positionals[0]), ref, preset, verbose: values.verbose });
}

export { decode };
