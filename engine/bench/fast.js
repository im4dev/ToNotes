#!/usr/bin/env node
// Benchmark de pasajes rápidos con señales sintéticas realistas.
// Mide cuántas notas de una melodía rápida detecta el motor (en orden), por timbre y tempo,
// con dinámica variable, reverberación de sala y ruido de micrófono.
// Uso: node bench/fast.js [--preset general] [--verbose]

import { createNoteEngine, INSTRUMENT_PRESETS, midiToFreq, noteFromMidi } from '../src/index.js';

const SR = 48000;
const args = process.argv.slice(2);
const presetName = args.includes('--preset') ? args[args.indexOf('--preset') + 1] : null;
const verbose = args.includes('--verbose');

// ---------- utilidades ----------

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Subsecuencia común más larga (notas esperadas que aparecen en orden). */
function lcs(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Int32Array(b.length + 1));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  }
  return dp[a.length][b.length];
}

/** Melodía aleatoria por pasos y saltos pequeños, como una obra real (incluye notas repetidas). */
function melody(count, lo, hi, rand) {
  const out = [Math.round(lo + (hi - lo) / 2)];
  while (out.length < count) {
    const r = rand();
    const step = r < 0.12 ? 0 : r < 0.75 ? (rand() < 0.5 ? -1 : 1) * (1 + Math.floor(rand() * 2)) : (rand() < 0.5 ? -1 : 1) * (3 + Math.floor(rand() * 5));
    out.push(Math.max(lo, Math.min(hi, out[out.length - 1] + step)));
  }
  return out;
}

// ---------- timbres (cada uno escribe una nota sumándola en `out`, permitiendo colas solapadas) ----------

const TIMBRES = {
  // Piano: armónicos con leve inarmonicidad, caída exponencial (más rápida en agudos), golpe de ataque.
  piano(out, start, dur, f, amp, rand) {
    const B = 0.0004, tail = Math.min(out.length - start, Math.round((dur + 0.35) * SR));
    const harm = [1, 0.6, 0.35, 0.25, 0.15, 0.1, 0.07, 0.05];
    for (let h = 0; h < harm.length; h++) {
      const fh = f * (h + 1) * Math.sqrt(1 + B * (h + 1) ** 2);
      if (fh > SR / 2.2) break;
      const decay = 2.5 + h * 1.2 + f / 400, ph = rand() * 6.28;
      for (let i = 0; i < tail; i++) {
        const t = i / SR;
        const rel = t > dur ? Math.exp(-(t - dur) * 25) : 1; // apagador al soltar la tecla
        out[start + i] += amp * harm[h] * Math.exp(-decay * t) * rel * Math.sin(2 * Math.PI * fh * t + ph);
      }
    }
    for (let i = 0; i < 0.004 * SR; i++) out[start + i] += amp * 0.3 * (rand() * 2 - 1) * (1 - i / (0.004 * SR));
  },
  // Violín: diente de sierra con vibrato, legato (sin silencios), ataque suave de arco.
  violin(out, start, dur, f, amp, rand) {
    const n = Math.min(out.length - start, Math.round(dur * SR)), vib = 4.5 + rand() * 2;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const fi = f * 2 ** ((25 / 1200) * Math.sin(2 * Math.PI * vib * t) * Math.min(1, t / 0.15));
      ph += (2 * Math.PI * fi) / SR;
      let s = 0;
      for (let h = 1; h <= 12 && fi * h < SR / 2.2; h++) s += Math.sin(h * ph) / h;
      const env = Math.min(1, t / 0.02) * Math.min(1, (dur - t) / 0.01);
      out[start + i] += amp * 0.5 * s * env;
    }
  },
  // Cuerda pulsada (guitarra): Karplus-Strong, cada nota se apaga al empezar la siguiente.
  guitarra(out, start, dur, f, amp, rand) {
    const n = Math.min(out.length - start, Math.round((dur + 0.02) * SR));
    const N = Math.max(2, Math.round(SR / f - 0.5));
    const line = new Float32Array(N).map(() => rand() * 2 - 1);
    let idx = 0, prev = 0;
    for (let i = 0; i < n; i++) {
      const cur = line[idx];
      line[idx] = 0.996 * 0.5 * (cur + prev);
      prev = cur;
      const rel = i / SR > dur ? Math.exp(-(i / SR - dur) * 200) : 1;
      out[start + i] += amp * 0.6 * cur * rel;
      idx = (idx + 1) % N;
    }
  },
};

const RANGES = { piano: [55, 84], violin: [57, 88], guitarra: [45, 76] };

/** Reverberación simple de sala: convolución con cola de ruido que decae (RT60 dado). */
function reverb(sig, rt60, mix, rand) {
  const len = Math.round(rt60 * SR);
  const ir = new Float32Array(len);
  for (let i = 0; i < len; i++) ir[i] = (rand() * 2 - 1) * Math.exp((-6.9 * i) / len);
  // Convolución por bloques dispersos (submuestreo de la IR) para que sea rápida.
  const out = Float32Array.from(sig);
  const taps = 400, scale = mix / Math.sqrt(taps) * 3;
  for (let k = 0; k < taps; k++) {
    const d = Math.round(0.008 * SR + rand() * (len - 0.008 * SR));
    const g = ir[d] * scale;
    for (let i = d; i < out.length; i++) out[i] += g * sig[i - d];
  }
  return out;
}

function render(timbre, notes, bpm, { dynamics, room, noiseDb }, seed) {
  const rand = rng(seed);
  const dur = 60 / bpm / 4; // semicorcheas
  const out = new Float32Array(Math.round((notes.length * dur + 1) * SR));
  notes.forEach((m, i) => {
    const amp = 0.5 * 10 ** ((dynamics ? -(rand() * 18) : 0) / 20); // hasta 18 dB de variación
    TIMBRES[timbre](out, Math.round((0.2 + i * dur) * SR), dur, midiToFreq(m), amp, rand);
  });
  let sig = room ? reverb(out, 0.6, 0.35, rand) : out;
  if (noiseDb !== null) {
    const a = 10 ** (noiseDb / 20);
    for (let i = 0; i < sig.length; i++) sig[i] += a * (rand() * 2 - 1);
  }
  return sig;
}

function detect(sig, preset, opts = {}) {
  const engine = createNoteEngine({ sampleRate: SR, minFreq: preset.minFreq, maxFreq: preset.maxFreq, ...opts });
  const events = [];
  for (let i = 0; i < sig.length; i += 1024) events.push(...engine.push(sig.subarray(i, i + 1024)).events);
  events.push(...engine.flush());
  return events.filter((e) => e.type === 'noteoff');
}

// ---------- escenarios ----------

const ALL_CONDITIONS = {
  limpio: { dynamics: false, room: false, noiseDb: null },
  dinámica: { dynamics: true, room: false, noiseDb: null },
  'sala+ruido': { dynamics: true, room: true, noiseDb: -50 },
};
const CONDITIONS = process.env.COND ? Object.fromEntries(Object.entries(ALL_CONDITIONS).filter(([k]) => k === process.env.COND)) : ALL_CONDITIONS;
const TEMPOS = process.env.TEMPOS ? process.env.TEMPOS.split(',').map(Number) : [90, 120, 150];
const NOTES = 48;

export function runBench({ engineOpts = {}, quiet = false } = {}) {
  let total = 0, hits = 0, extra = 0;
  const rows = [];
  for (const timbre of Object.keys(TIMBRES)) {
    const preset = INSTRUMENT_PRESETS[presetName ?? (timbre === 'violin' ? 'violin' : timbre === 'guitarra' ? 'guitarra' : 'piano')];
    for (const [cond, c] of Object.entries(CONDITIONS)) {
      const cells = [];
      for (const bpm of TEMPOS) {
        let h = 0, x = 0, n = 0;
        for (const seed of [11, 22, 33]) {
          const notes = melody(NOTES, ...RANGES[timbre], rng(seed));
          const got = detect(render(timbre, notes, bpm, c, seed * 7), preset, engineOpts);
          const hit = lcs(notes, got.map((e) => e.midi));
          h += hit; x += got.length - hit; n += notes.length;
          if (verbose && hit < notes.length) {
            console.log(`  ${timbre} ${cond} ${bpm}bpm seed ${seed}: ${hit}/${notes.length}`);
            console.log(`    esperado:  ${notes.map((m) => noteFromMidi(m).label).join(' ')}`);
            console.log(`    detectado: ${got.map((e) => noteFromMidi(e.midi).label).join(' ')}`);
          }
        }
        total += n; hits += h; extra += x;
        cells.push(`${((100 * h) / n).toFixed(0).padStart(3)}%${x ? ` +${x}` : ''}`.padEnd(10));
      }
      rows.push(`${timbre.padEnd(9)} ${cond.padEnd(11)} ${cells.join(' ')}`);
    }
  }
  if (!quiet) {
    console.log(`semicorcheas a: ${TEMPOS.map((t) => `${t} bpm`.padEnd(10)).join(' ')}  (% detectadas en orden, +extra)`);
    for (const r of rows) console.log(r);
    console.log(`\nTOTAL: ${hits}/${total} (${((100 * hits) / total).toFixed(1)}%), ${extra} detecciones extra`);
  }
  return { hits, total, extra };
}

export { TIMBRES, render, melody, rng };

if (import.meta.url === `file://${process.argv[1]}`) runBench();
