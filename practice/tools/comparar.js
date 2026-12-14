#!/usr/bin/env node
// Compara una interpretación contra una partitura, como lo haría la plataforma.
//
//   node practice/tools/comparar.js <pieza|archivo> --audio grabacion.wav [--modo corrida] [--instrumento violin]
//   node practice/tools/comparar.js <pieza|archivo> --secuencia "Fa#4 Fa#4 Sol4 …"
//
// <pieza> = id de la biblioteca (twinkle, lightly-row, song-of-the-wind, himno-alegria) o un
// archivo en el formato de texto de practice/score.js.
// Con --audio, la grabación pasa por el motor y el seguidor en tiempo simulado (igual que en vivo).
// Siempre muestra además la alineación global offline (cuántas notas coinciden en orden).

import { readFileSync, existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createNoteEngine, INSTRUMENT_PRESETS, noteFromMidi } from '../../engine/src/index.js';
import { decode, speakerSim } from '../../engine/bench/real.js';
import { parseScore, playable } from '../score.js';
import { parseSequence } from '../notation.js';
import { alignToScore, countSteps } from '../align.js';
import { createFollower } from '../follower.js';
import { LIBRARY } from '../library.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    audio: { type: 'string' }, secuencia: { type: 'string' },
    modo: { type: 'string', default: 'corrida' }, instrumento: { type: 'string', default: 'violin' },
    parlante: { type: 'boolean', default: false },
  },
});
if (positionals.length !== 1 || (!values.audio && !values.secuencia)) {
  console.error('Uso: node practice/tools/comparar.js <pieza|archivo> (--audio grabacion.wav | --secuencia "…") [--modo corrida|practica] [--instrumento violin] [--parlante]');
  process.exit(1);
}

const score = LIBRARY.find((s) => s.id === positionals[0])
  ?? (existsSync(positionals[0]) ? parseScore(readFileSync(positionals[0], 'utf8')) : null);
if (!score) { console.error(`No existe la pieza ni el archivo "${positionals[0]}"`); process.exit(1); }
const label = (m) => noteFromMidi(m).solfege;

// Eventos de notas: del motor (audio) o una secuencia sin tiempos (0.5 s por nota).
let events = [];
if (values.audio) {
  const preset = INSTRUMENT_PRESETS[values.instrumento];
  let audio = decode(values.audio);
  if (values.parlante) audio = speakerSim(audio, 1);
  const engine = createNoteEngine({ sampleRate: 48000, minFreq: preset.minFreq, maxFreq: preset.maxFreq });
  for (let i = 0; i < audio.length; i += 512) {
    const now = Math.min(audio.length, i + 512) / 48000;
    for (const ev of engine.push(audio.subarray(i, i + 512)).events) events.push({ ...ev, now });
    events.push({ type: 'tick', now });
  }
  for (const ev of engine.flush()) events.push({ ...ev, now: audio.length / 48000 });
} else {
  parseSequence(values.secuencia).forEach((midi, k) => {
    events.push({ type: 'noteon', midi, time: k * 0.5, now: k * 0.5 });
    events.push({ type: 'noteoff', midi, time: k * 0.5 + 0.4, duration: 0.4, now: k * 0.5 + 0.4 });
  });
}

// 1) Seguidor (lo que vería el alumno).
const follower = createFollower(score, { mode: values.modo });
const feedback = [];
for (const ev of events) {
  if (ev.type === 'noteon') feedback.push(...follower.noteOn(ev));
  else if (ev.type === 'noteoff') feedback.push(...follower.noteOff(ev));
  else feedback.push(...follower.tick(ev.now));
}
const s = follower.summary();
console.log(`${score.title} — modo ${values.modo}, ${s.total} notas`);
console.log(`  estado final: ${follower.state.status}${follower.state.status !== 'terminado' ? ` (esperando la nota ${follower.state.index + 1}: ${label(follower.state.expected.midi)})` : ''}`);
console.log(`  bien a la primera ${s.firstTry} (${(100 * s.accuracy).toFixed(0)}%) · corregidas ${s.corrected} · equivocadas ${s.wrong} · saltadas ${s.skipped} · errores ${s.errors} · extra ${s.extras}`);
for (const f of feedback) {
  const t = follower.targets[f.index];
  if (f.type === 'error') console.log(`  ✗ nota ${f.index + 1} (compás ${t.measure}): ${f.kind}${f.played != null ? `, tocó ${label(f.played)}` : ''} — era ${label(f.expected)}`);
  if (f.type === 'retroceso') console.log(`  ↺ retrocede de la nota ${f.from + 1} al compás ${f.measure} (nota ${f.to + 1})`);
}

// 2) Alineación global offline (referencia).
const played = events.filter((e) => e.type === 'noteoff' && e.duration >= 0.06).map((e) => e.midi);
const c = countSteps(alignToScore(playable(score).map((n) => n.midi), played));
console.log(`  alineación offline: ✓ ${c.ok} · octava ${c.octava} · ✗ ${c.error} · faltan ${c.falta} · sobran ${c.sobra}`);
