import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeFrequency, noteFromMidi, freqToMidi, midiToFreq } from '../src/notes.js';

test('A4 = 440 Hz', () => {
  const n = describeFrequency(440);
  assert.equal(n.label, 'A4');
  assert.equal(n.solfege, 'La4');
  assert.equal(n.midi, 69);
  assert.equal(n.cents, 0);
});

test('Do central y cents', () => {
  assert.equal(describeFrequency(261.63).label, 'C4');
  assert.equal(describeFrequency(261.63).solfege, 'Do4');
  const sharp = describeFrequency(midiToFreq(60) * 2 ** (20 / 1200));
  assert.equal(sharp.label, 'C4');
  assert.ok(Math.abs(sharp.cents - 20) < 0.2);
  const flat = describeFrequency(midiToFreq(60) * 2 ** (-30 / 1200));
  assert.ok(Math.abs(flat.cents + 30) < 0.2);
});

test('bemoles y sostenidos', () => {
  assert.equal(noteFromMidi(61).label, 'C#4');
  assert.equal(noteFromMidi(61, { flats: true }).label, 'Db4');
  assert.equal(noteFromMidi(70, { flats: true }).solfege, 'Sib4');
});

test('afinación A4 = 442', () => {
  assert.equal(describeFrequency(442, { a4: 442 }).cents, 0);
  assert.ok(Math.abs(freqToMidi(440, 442) - 69) > 0.07);
});

test('octavas extremas', () => {
  assert.equal(noteFromMidi(21).label, 'A0');
  assert.equal(noteFromMidi(108).label, 'C8');
  assert.equal(noteFromMidi(28).label, 'E1');
});
