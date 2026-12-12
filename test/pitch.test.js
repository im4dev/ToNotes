import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPitchDetector } from '../src/pitch.js';
import { freqToMidi } from '../src/notes.js';
import { tone, TIMBRES, pluck, noise, mix, midiToFreq } from './synth.js';

const centsError = (got, want) => 1200 * Math.log2(got / want);

function detectAt(signal, sr, frameSize, opts = {}, offset = 0.1) {
  const det = createPitchDetector({ sampleRate: sr, frameSize, ...opts });
  const start = Math.round(offset * sr);
  return det.detect(signal.subarray(start, start + frameSize));
}

// Los timbres con fundamental débil se prueban hasta C7 (2093 Hz): ninguna voz ni
// instrumento con ese tipo de espectro llega más arriba.
const TOP = { segundoFuerte: 96, voz: 96 };

for (const sr of [44100, 48000]) {
  for (const [name, harmonics] of Object.entries(TIMBRES)) {
    const top = TOP[name] ?? 108;
    test(`timbre "${name}" @ ${sr} Hz: E1..MIDI ${top} dentro de ±3 cents`, () => {
      let worst = 0;
      for (let midi = 28; midi <= top; midi++) {
        const f = midiToFreq(midi);
        const sig = tone(f, 0.3, sr, harmonics);
        const r = detectAt(sig, sr, 4096);
        assert.ok(r, `sin detección para MIDI ${midi}`);
        const err = centsError(r.freq, f);
        assert.equal(Math.round(freqToMidi(r.freq)), midi, `MIDI ${midi} (${f.toFixed(1)} Hz) detectado como ${r.freq.toFixed(1)} Hz`);
        assert.ok(r.clarity > 0.9, `claridad baja ${r.clarity} en MIDI ${midi}`);
        worst = Math.max(worst, Math.abs(err));
      }
      assert.ok(worst < 3, `peor error ${worst.toFixed(2)} cents`);
    });
  }
}

test('cuerda pulsada (Karplus-Strong) E2..E5: nota correcta', () => {
  const sr = 48000;
  for (let midi = 40; midi <= 76; midi++) {
    const f = midiToFreq(midi);
    const r = detectAt(pluck(f, 0.5, sr), sr, 4096, {}, 0.15);
    assert.ok(r, `sin detección MIDI ${midi}`);
    assert.equal(Math.round(freqToMidi(r.freq)), midi, `MIDI ${midi}: ${r.freq.toFixed(2)} Hz`);
    assert.ok(Math.abs(centsError(r.freq, f)) < 10, `MIDI ${midi}: ${centsError(r.freq, f).toFixed(1)} cents`);
  }
});

function rms(sig) {
  let s = 0;
  for (const v of sig) s += v * v;
  return Math.sqrt(s / sig.length);
}

for (const [label, noiseAmp, minSnr] of [['moderado', 0.04, 12], ['fuerte', 0.1, 6]]) {
  test(`tono con ruido ${label}: nota correcta sin errores de octava`, () => {
    const sr = 44100;
    for (const midi of [40, 52, 64, 76, 88]) {
      const f = midiToFreq(midi);
      const clean = tone(f, 0.3, sr, TIMBRES.sierra, { amp: 0.5 });
      const n = noise(0.3, sr, noiseAmp, midi);
      const snr = 20 * Math.log10(rms(clean) / rms(n));
      assert.ok(snr >= minSnr, `SNR ${snr.toFixed(1)} dB`);
      const r = detectAt(mix(clean, n), sr, 4096);
      assert.equal(Math.round(freqToMidi(r.freq)), midi, `MIDI ${midi} con SNR ${snr.toFixed(1)} dB → ${r.freq.toFixed(1)} Hz`);
    }
  });
}

test('ruido blanco puro tiene claridad baja', () => {
  const r = detectAt(noise(0.3, 44100, 0.3), 44100, 4096);
  assert.ok(!r || r.clarity < 0.5, `claridad ${r?.clarity}`);
});

test('silencio absoluto devuelve null', () => {
  assert.equal(detectAt(new Float32Array(20000), 44100, 4096), null);
});

test('frameSize insuficiente lanza error explicativo', () => {
  assert.throws(() => createPitchDetector({ sampleRate: 48000, frameSize: 1024, minFreq: 40 }), /demasiado chico/);
});

test('ruido de bajo nivel nunca produce NaN ni períodos fuera de rango', () => {
  const sr = 44100;
  const det = createPitchDetector({ sampleRate: sr, frameSize: 4096, minFreq: 40 });
  for (let seed = 1; seed <= 300; seed++) {
    const r = det.detect(noise(0.1, sr, 0.005, seed).subarray(0, 4096));
    if (r) {
      assert.ok(Number.isFinite(r.freq) && Number.isFinite(r.clarity), `seed ${seed}: ${JSON.stringify(r)}`);
      assert.ok(r.freq >= 39 && r.freq <= 5000, `seed ${seed}: ${r.freq}`);
    }
  }
});
