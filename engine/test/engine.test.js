import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNoteEngine } from '../src/index.js';
import { tone, TIMBRES, pluck, noise, silence, concat, envelope, midiToFreq } from './synth.js';

const SR = 48000;

function run(signal, opts = {}, chunk = 1024) {
  const engine = createNoteEngine({ sampleRate: SR, ...opts });
  const events = [];
  for (let i = 0; i < signal.length; i += chunk) {
    events.push(...engine.push(signal.subarray(i, i + chunk)).events);
  }
  events.push(...engine.flush());
  return events;
}

const notesOf = (events) => events.filter((e) => e.type === 'noteoff');

test('melodía con pausas: Do Re Mi Fa Sol', () => {
  const midis = [60, 62, 64, 65, 67];
  const sig = concat(...midis.flatMap((m) => [
    envelope(tone(midiToFreq(m), 0.4, SR, TIMBRES.sierra), SR), silence(0.15, SR),
  ]));
  const notes = notesOf(run(sig));
  assert.deepEqual(notes.map((n) => n.solfege), ['Do4', 'Re4', 'Mi4', 'Fa4', 'Sol4']);
  for (const n of notes) {
    assert.ok(Math.abs(n.duration - 0.4) < 0.08, `${n.label} duró ${n.duration.toFixed(3)} s`);
    assert.ok(Math.abs(n.cents) <= 2, `${n.label} desafinado ${n.cents}`);
  }
  // inicios aproximadamente donde empiezan las notas (cada 0.55 s)
  notes.forEach((n, i) => assert.ok(Math.abs(n.start - i * 0.55) < 0.06, `${n.label} empieza en ${n.start.toFixed(3)}`));
});

test('legato (sin silencios entre notas) y saltos de octava', () => {
  const midis = [57, 69, 64, 52, 76, 45];
  const sig = concat(...midis.map((m) => tone(midiToFreq(m), 0.3, SR, TIMBRES.impares)));
  const notes = notesOf(run(sig));
  assert.deepEqual(notes.map((n) => n.midi), midis);
});

test('misma nota repetida 3 veces (re-ataque) se cuenta 3 veces', () => {
  const f = midiToFreq(55);
  const sig = concat(pluck(f, 0.5, SR, { seed: 1 }), pluck(f, 0.5, SR, { seed: 2 }), pluck(f, 0.5, SR, { seed: 3 }));
  const notes = notesOf(run(sig));
  assert.equal(notes.length, 3, notes.map((n) => `${n.label}@${n.start.toFixed(2)}`).join(' '));
  assert.ok(notes.every((n) => n.label === 'G3'));
});

test('misma nota repetida rápido (cada 0.25 s) se cuenta cada vez', () => {
  const f = midiToFreq(64);
  const sig = concat(...[1, 2, 3, 4, 5].map((seed) => pluck(f, 0.25, SR, { seed })));
  const notes = notesOf(run(sig));
  assert.equal(notes.length, 5, notes.map((n) => `${n.label}@${n.start.toFixed(2)}`).join(' '));
});

test('crescendo sin caída previa NO es un re-ataque', () => {
  const sig = tone(midiToFreq(62), 2, SR, TIMBRES.sierra, { amp: 0.6 });
  for (let i = 0; i < sig.length; i++) sig[i] *= 0.05 + 0.95 * (i / sig.length) ** 2;
  const notes = notesOf(run(envelope(sig, SR)));
  assert.equal(notes.length, 1, notes.map((n) => `${n.label}@${n.start.toFixed(2)}`).join(' '));
});

test('vibrato con oscilación de volumen (±2.5 dB) sigue siendo una sola nota', () => {
  for (const [midi, hz] of [[62, 5], [69, 6], [76, 7]]) {
    const sig = tone(midiToFreq(midi), 2, SR, TIMBRES.sierra, { vibratoCents: 30, vibratoHz: hz });
    for (let i = 0; i < sig.length; i++) sig[i] *= 10 ** ((2.5 * Math.sin((2 * Math.PI * hz * i) / SR)) / 20);
    const notes = notesOf(run(envelope(sig, SR), { minFreq: 180, maxFreq: 3600 }));
    assert.equal(notes.length, 1, `MIDI ${midi}: ${notes.map((n) => `${n.label}@${n.start.toFixed(2)}`).join(' ')}`);
  }
});

test('vibrato de ±35 cents es una sola nota', () => {
  const sig = envelope(tone(midiToFreq(69), 1.5, SR, TIMBRES.voz, { vibratoCents: 35 }), SR);
  const notes = notesOf(run(sig));
  assert.equal(notes.length, 1);
  assert.equal(notes[0].label, 'A4');
});

test('melodía de guitarra (cuerda pulsada) E2..E4', () => {
  const midis = [40, 45, 50, 55, 59, 64];
  const sig = concat(...midis.map((m, i) => pluck(midiToFreq(m), 0.45, SR, { seed: i + 1 })));
  const notes = notesOf(run(sig, { minFreq: 70, maxFreq: 1400 }));
  assert.deepEqual(notes.map((n) => n.label), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
});

test('ruido y silencio no generan notas', () => {
  const sig = concat(silence(0.5, SR), noise(1, SR, 0.2), silence(0.5, SR));
  assert.equal(notesOf(run(sig)).length, 0);
});

test('el resultado no depende del tamaño de los trozos de audio', () => {
  const sig = concat(...[60, 64, 67, 72].map((m) => envelope(tone(midiToFreq(m), 0.3, SR, TIMBRES.sierra), SR)));
  const ref = JSON.stringify(run(sig, {}, sig.length));
  for (const chunk of [128, 333, 2048]) assert.equal(JSON.stringify(run(sig, {}, chunk)), ref);
});

test('bemoles, solfeo y A4 = 442', () => {
  const sig = envelope(tone(442 * 2 ** (1 / 12), 0.5, SR, TIMBRES.sierra), SR);
  const [n] = notesOf(run(sig, { a4: 442, flats: true }));
  assert.equal(n.label, 'Bb4');
  assert.equal(n.solfege, 'Sib4');
  assert.ok(Math.abs(n.cents) <= 1);
});

test('rendimiento: procesa mucho más rápido que tiempo real', () => {
  const sig = tone(midiToFreq(60), 10, SR, TIMBRES.sierra);
  const t0 = performance.now();
  run(sig);
  const secs = (performance.now() - t0) / 1000;
  const factor = 10 / secs;
  console.log(`  velocidad: ${factor.toFixed(0)}x tiempo real (10 s de audio en ${(secs * 1000).toFixed(0)} ms)`);
  assert.ok(factor > 5);
});
