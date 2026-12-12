// Motor de notas: recibe audio crudo (Float32, mono) en trozos de cualquier tamaño
// y devuelve cuadros de análisis + eventos de nota.

import { createPitchDetector } from './pitch.js';
import { createNoteTracker } from './tracker.js';
import { describeFrequency } from './notes.js';
import { nextPow2 } from './fft.js';

export { createPitchDetector } from './pitch.js';
export { createNoteTracker } from './tracker.js';
export { freqToMidi, midiToFreq, noteFromMidi, describeFrequency } from './notes.js';

/** Rangos típicos por instrumento (Hz). Un rango más estrecho = menos latencia y menos errores. */
export const INSTRUMENT_PRESETS = {
  general: { label: 'General', minFreq: 40, maxFreq: 4200 },
  piano: { label: 'Piano', minFreq: 27, maxFreq: 4200 },
  guitarra: { label: 'Guitarra', minFreq: 70, maxFreq: 1400 },
  bajo: { label: 'Bajo', minFreq: 30, maxFreq: 450 },
  voz: { label: 'Voz', minFreq: 70, maxFreq: 1100 },
  violin: { label: 'Violín', minFreq: 180, maxFreq: 3600 },
  flauta: { label: 'Flauta / vientos agudos', minFreq: 240, maxFreq: 2700 },
  ukulele: { label: 'Ukulele', minFreq: 250, maxFreq: 1100 },
};

/**
 * @param {object} opts
 * @param {number} opts.sampleRate
 * @param {number} [opts.minFreq=40]
 * @param {number} [opts.maxFreq=4200]
 * @param {number} [opts.frameSize]   por defecto: la potencia de 2 mínima para minFreq
 * @param {number} [opts.hopSize]     por defecto ≈ 10 ms
 * @param {number} [opts.silenceDb=-70] por debajo de este nivel (dBFS) no se analiza.
 *   Es bajo a propósito: el filtro de claridad ya descarta el ruido, y la ganancia de los micrófonos varía mucho.
 * @param {number} [opts.minClarity=0.85] claridad mínima para considerar que hay una nota
 * @param {number} [opts.threshold=0.15] umbral YIN
 * @param {number} [opts.a4=440]
 * @param {boolean} [opts.flats=false] usar bemoles en lugar de sostenidos
 * Además acepta las opciones de createNoteTracker (attackFrames, releaseFrames, ...).
 */
export function createNoteEngine(opts) {
  const {
    sampleRate, minFreq = 40, maxFreq = 4200, silenceDb = -70, minClarity = 0.85,
    threshold = 0.15, a4 = 440, flats = false,
  } = opts;
  if (!sampleRate) throw new Error('sampleRate es obligatorio');
  const frameSize = opts.frameSize ?? nextPow2(2 * Math.ceil(sampleRate / minFreq));
  const hopSize = opts.hopSize ?? nextPow2(Math.round(sampleRate / 100));

  const detector = createPitchDetector({ sampleRate, frameSize, minFreq, maxFreq, threshold });
  // La historia para detectar re-ataques debe cubrir la ventana completa: el RMS de un cuadro
  // promedia frameSize muestras, así que la subida de nivel de un ataque se reparte en varios cuadros.
  const retriggerWindow = opts.retriggerWindow ?? Math.ceil(frameSize / hopSize) + 1;
  const tracker = createNoteTracker({ ...opts, minClarity, retriggerWindow, a4, flats });
  const buffer = new Float32Array(frameSize);
  let sinceHop = 0;
  let total = 0;

  function analyze(frames, events) {
    let sum = 0;
    for (let i = 0; i < frameSize; i++) sum += buffer[i] * buffer[i];
    const rms = Math.sqrt(sum / frameSize);
    const db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
    const res = db >= silenceDb ? detector.detect(buffer) : null;
    const voiced = !!res && res.clarity >= minClarity;
    const frame = {
      time: Math.max(0, (total - frameSize / 2) / sampleRate),
      rms,
      db,
      freq: res ? res.freq : null,
      clarity: res ? res.clarity : 0,
      // nota "cruda" de este cuadro (solo si la claridad es alta); para la nota estable usar los eventos
      note: voiced ? describeFrequency(res.freq, { a4, flats }) : null,
      voiced,
    };
    frames.push(frame);
    for (const ev of tracker.update(frame)) events.push(ev);
  }

  /**
   * @param {Float32Array} samples  audio mono en [-1, 1]
   * @returns {{frames: object[], events: object[]}}
   */
  function push(samples) {
    const frames = [];
    const events = [];
    let i = 0;
    while (i < samples.length) {
      const k = Math.min(hopSize - sinceHop, samples.length - i);
      buffer.copyWithin(0, k);
      buffer.set(samples.subarray(i, i + k), frameSize - k);
      i += k;
      sinceHop += k;
      total += k;
      if (sinceHop === hopSize) {
        sinceHop = 0;
        analyze(frames, events);
      }
    }
    return { frames, events };
  }

  function flush() {
    return tracker.flush();
  }

  function reset() {
    buffer.fill(0); sinceHop = 0; total = 0; tracker.reset();
  }

  return {
    push, flush, reset,
    sampleRate, frameSize, hopSize,
    /** latencia aproximada de detección en segundos */
    latency: frameSize / 2 / sampleRate,
    get currentNote() { return tracker.current; },
  };
}
