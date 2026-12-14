// Generadores de señales de prueba que imitan timbres de distintos instrumentos.

import { midiToFreq } from '../src/notes.js';

/** Tono con amplitudes de armónicos dadas: harmonics[0] = fundamental. */
export function tone(freq, seconds, sr, harmonics = [1], { amp = 0.5, vibratoCents = 0, vibratoHz = 5.5, phase = 0 } = {}) {
  const n = Math.round(seconds * sr);
  const out = new Float32Array(n);
  const norm = harmonics.reduce((a, b) => a + Math.abs(b), 0);
  let ph = phase;
  for (let i = 0; i < n; i++) {
    const f = vibratoCents ? freq * 2 ** ((vibratoCents / 1200) * Math.sin((2 * Math.PI * vibratoHz * i) / sr)) : freq;
    ph += (2 * Math.PI * f) / sr;
    let s = 0;
    for (let h = 0; h < harmonics.length; h++) {
      if (harmonics[h] && f * (h + 1) < sr / 2) s += harmonics[h] * Math.sin((h + 1) * ph);
    }
    out[i] = (amp * s) / norm;
  }
  return out;
}

export const TIMBRES = {
  seno: [1],
  sierra: Array.from({ length: 20 }, (_, i) => 1 / (i + 1)),             // cuerdas frotadas / metales
  impares: Array.from({ length: 15 }, (_, i) => (i % 2 === 0 ? 1 / (i + 1) : 0)), // clarinete
  segundoFuerte: [0.4, 1, 0.6, 0.3, 0.2],                                 // fundamental débil
  voz: [1, 0.8, 0.6, 0.9, 0.3, 0.2, 0.15, 0.1],                            // formantes aprox.
};

/** Cuerda pulsada (Karplus-Strong): decae y tiene leve inarmonicidad, como una guitarra. */
export function pluck(freq, seconds, sr, { amp = 0.6, seed = 1 } = {}) {
  const n = Math.round(seconds * sr);
  const out = new Float32Array(n);
  const period = sr / freq;
  // El pasa-bajos aporta 0.5 muestras de retardo; el resto lo completa un all-pass.
  let N = Math.floor(period - 0.5);
  let frac = period - 0.5 - N;
  if (frac < 0.1) { N -= 1; frac += 1; }
  const c = (1 - frac) / (1 + frac);
  const line = new Float32Array(N);
  let s = seed;
  for (let i = 0; i < N; i++) { s = (s * 16807) % 2147483647; line[i] = (s / 2147483647) * 2 - 1; }
  let idx = 0, prev = 0, apX = 0, apY = 0;
  for (let i = 0; i < n; i++) {
    const cur = line[idx];
    const lp = 0.996 * 0.5 * (cur + prev);
    prev = cur;
    const y = c * lp + apX - c * apY; // all-pass para afinar fino
    apX = lp; apY = y;
    line[idx] = y;
    out[i] = amp * cur;
    idx = (idx + 1) % N;
  }
  return out;
}

export function noise(seconds, sr, amp = 0.3, seed = 7) {
  const n = Math.round(seconds * sr);
  const out = new Float32Array(n);
  let s = seed;
  for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; out[i] = amp * ((s / 2147483647) * 2 - 1); }
  return out;
}

export function silence(seconds, sr) {
  return new Float32Array(Math.round(seconds * sr));
}

export function concat(...parts) {
  const out = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export function mix(a, b) {
  const out = new Float32Array(Math.max(a.length, b.length));
  for (let i = 0; i < out.length; i++) out[i] = (a[i] ?? 0) + (b[i] ?? 0);
  return out;
}

/** Envolvente ataque/caída lineal para que los cortes no hagan clicks. */
export function envelope(sig, sr, attack = 0.01, release = 0.02) {
  const a = Math.round(attack * sr), r = Math.round(release * sr);
  for (let i = 0; i < a && i < sig.length; i++) sig[i] *= i / a;
  for (let i = 0; i < r && i < sig.length; i++) sig[sig.length - 1 - i] *= i / r;
  return sig;
}

export { midiToFreq };
