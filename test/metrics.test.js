import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNoteEngine } from '../src/index.js';
import { tone, TIMBRES, pluck, silence, concat, envelope, midiToFreq } from './synth.js';

const SR = 48000;

function notesOf(signal, opts = {}) {
  const engine = createNoteEngine({ sampleRate: SR, ...opts });
  const events = [];
  for (let i = 0; i < signal.length; i += 1024) {
    events.push(...engine.push(signal.subarray(i, i + 1024)).events);
  }
  events.push(...engine.flush());
  return events.filter((e) => e.type === 'noteoff');
}

test('volumen y estabilidad en tono plano fuerte vs suave', () => {
  const loud = envelope(tone(midiToFreq(69), 0.5, SR, TIMBRES.sierra, { amp: 0.8 }), SR);
  const soft = envelope(tone(midiToFreq(69), 0.5, SR, TIMBRES.sierra, { amp: 0.1 }), SR);
  const [nLoud] = notesOf(loud);
  const [nSoft] = notesOf(soft);

  assert.ok(nLoud.metrics.peakDb > nSoft.metrics.peakDb + 15);
  assert.ok(nLoud.metrics.avgDb > nSoft.metrics.avgDb + 15);
  assert.ok(nLoud.metrics.stabilityCents < 2);
  assert.ok(nLoud.metrics.pitchRangeCents < 3);
  assert.ok(nLoud.metrics.avgClarity > 0.95);
  assert.equal(nLoud.metrics.vibrato.present, false);
});

test('detección de vibrato (frecuencia y profundidad)', () => {
  const sig = envelope(tone(midiToFreq(69), 1.5, SR, TIMBRES.voz, { vibratoCents: 35, vibratoHz: 5.5 }), SR);
  const [n] = notesOf(sig);

  assert.equal(n.metrics.vibrato.present, true);
  assert.ok(Math.abs(n.metrics.vibrato.rateHz - 5.5) < 0.7, `rateHz=${n.metrics.vibrato.rateHz}`);
  assert.ok(Math.abs(n.metrics.vibrato.depthCents - 35) < 8, `depthCents=${n.metrics.vibrato.depthCents}`);
});

test('suavidad de ataque: ataque rápido vs ataque lento', () => {
  const fast = pluck(midiToFreq(55), 0.5, SR, { seed: 1 });
  const slow = envelope(tone(midiToFreq(55), 0.6, SR, TIMBRES.sierra), SR, 0.25, 0.05);
  const [nFast] = notesOf(fast);
  const [nSlow] = notesOf(slow);

  assert.ok(nFast.metrics.attackMs < 60, `fast attackMs=${nFast.metrics.attackMs}`);
  assert.ok(nSlow.metrics.attackMs > 120, `slow attackMs=${nSlow.metrics.attackMs}`);
  assert.ok(nFast.metrics.dynamicRangeDb > 5, `pluck debe decaer: ${nFast.metrics.dynamicRangeDb}`);
});

test('articulación (attack, legato, reattack), IOI y pausas', () => {
  const f1 = midiToFreq(60);
  const f2 = midiToFreq(64);
  const sig = concat(
    envelope(tone(f1, 0.35, SR, TIMBRES.impares), SR),
    tone(f2, 0.35, SR, TIMBRES.impares),
    silence(0.2, SR),
    pluck(midiToFreq(55), 0.5, SR, { seed: 1 }),
    pluck(midiToFreq(55), 0.5, SR, { seed: 2 }),
  );
  const notes = notesOf(sig);
  assert.equal(notes.length, 4);

  assert.equal(notes[0].metrics.articulation, 'attack');
  assert.equal(notes[0].metrics.ioi, null);
  assert.equal(notes[0].metrics.gapBeforeMs, null);

  assert.equal(notes[1].metrics.articulation, 'legato');
  assert.equal(notes[1].metrics.gapBeforeMs, 0);
  assert.ok(Math.abs(notes[1].metrics.ioi - 0.35) < 0.06, `ioi1=${notes[1].metrics.ioi}`);

  assert.equal(notes[2].metrics.articulation, 'attack');
  assert.ok(notes[2].metrics.gapBeforeMs > 150, `gap2=${notes[2].metrics.gapBeforeMs}`);

  assert.equal(notes[3].metrics.articulation, 'reattack');
  assert.equal(notes[3].metrics.gapBeforeMs, 0);
  assert.ok(Math.abs(notes[3].metrics.ioi - 0.5) < 0.08, `ioi3=${notes[3].metrics.ioi}`);
});
