// Convierte la secuencia de cuadros (frecuencia por cuadro) en eventos de nota:
// noteon / noteoff, con duración, frecuencia mediana y desviación en cents.
//
// Reglas principales:
//  - Histéresis de claridad: empezar una nota exige claridad alta (minClarity);
//    mantenerla solo exige holdClarity. Así las colas que se debilitan no se parten.
//  - Piso de ruido adaptativo: sin nota sonando, solo arranca una nota si el nivel
//    supera el piso reciente en startMarginDb. Una cola que se apaga nunca lo logra.
//  - Legato: con una nota sonando, se puede cambiar a otra sin ataque nuevo solo si el
//    nivel sigue cerca del pico de la nota actual (legatoRangeDb).
//  - Enmascaramiento: justo después de terminar una nota, su cola (que puede resonar y
//    batir varios segundos) no puede iniciar notas nuevas salvo que haya un ataque real.
//  - Re-ataque: una subida brusca de nivel en la misma nota la cuenta otra vez.

import { freqToMidi, midiToFreq, noteFromMidi } from './notes.js';

/**
 * @param {object} [opts]
 * @param {number} [opts.minClarity=0.85]   claridad para empezar una nota
 * @param {number} [opts.holdClarity=0.6]   claridad para mantener una nota que ya suena
 * @param {number} [opts.attackFrames=3]    cuadros consecutivos para confirmar una nota nueva
 * @param {number} [opts.releaseFrames=5]   cuadros sin tono para cerrar la nota
 * @param {number} [opts.hysteresis=0.2]    semitonos extra de tolerancia (vibrato, bends)
 * @param {number} [opts.startMarginDb=10]  dB sobre el piso de ruido para iniciar una nota
 * @param {number} [opts.floorRiseDb=6]     dB/s a los que el piso de ruido puede subir
 * @param {number} [opts.legatoRangeDb=12]  rango bajo el pico de la nota actual en el que se acepta un cambio legato
 * @param {number} [opts.maskDb=12]         tras terminar una nota, otra nueva sin ataque debe sonar a menos de maskDb de su pico…
 * @param {number} [opts.maskDecayDb=10]    …umbral que baja maskDecayDb por segundo (evita notas falsas en colas que resuenan)
 * @param {number} [opts.retriggerDb=8]     subida rápida de nivel (vs. mínimo reciente) que cuenta como ataque; 0 = desactivado
 * @param {number} [opts.dipDb=6]         caída mínima desde el pico de la nota antes de un re-ataque
 * @param {number} [opts.retriggerWindow=4] cuadros de historia para medir ese mínimo
 */
export function createNoteTracker({
  minClarity = 0.85,
  holdClarity = 0.6,
  attackFrames = 3,
  releaseFrames = 5,
  hysteresis = 0.2,
  startMarginDb = 10,
  floorRiseDb = 6,
  legatoRangeDb = 12,
  maskDb = 12,
  maskDecayDb = 10,
  retriggerDb = 8,
  dipDb = 6,
  retriggerWindow = 4,
  a4 = 440,
  flats = false,
} = {}) {
  let current = null;   // nota sonando
  let candidate = null; // posible nota nueva aún no confirmada
  let unvoiced = 0;
  const INITIAL_FLOOR_DB = -90; // desde aquí baja al instante o sube despacio
  let floorDb = INITIAL_FLOOR_DB;
  let lastTime = null;
  let lastEnded = null; // { time, peakDb } de la última nota terminada
  const dbHistory = [];

  function startNote(midi, start, pitches, time, db) {
    current = { midi, start, pitches, lastVoiced: time, frames: pitches.length, peakDb: db, valleyDb: db };
    return { type: 'noteon', time: start, ...noteFromMidi(midi, { flats }) };
  }

  function endNote(time) {
    const sorted = [...current.pitches].sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1];
    const ev = {
      type: 'noteoff',
      time,
      start: current.start,
      duration: Math.max(0, time - current.start),
      ...noteFromMidi(current.midi, { flats }),
      freq: midiToFreq(median, a4),
      cents: Math.round((median - current.midi) * 100),
    };
    lastEnded = { time, peakDb: current.peakDb };
    current = null;
    return ev;
  }

  /**
   * @param {{time:number, freq:number|null, clarity:number, db:number}} frame
   * @returns {Array<object>} eventos generados por este cuadro (normalmente ninguno)
   */
  function update({ time, freq, clarity, db: rawDb }) {
    const events = [];
    const db = Math.max(-120, rawDb); // el silencio digital da -Infinity
    // Piso de ruido: baja de inmediato, sube despacio.
    const dt = lastTime === null ? 0 : Math.max(0, time - lastTime);
    lastTime = time;
    floorDb = Math.min(db, floorDb + floorRiseDb * dt);
    const recentMin = dbHistory.length ? Math.min(...dbHistory) : db;
    dbHistory.push(db);
    if (dbHistory.length > retriggerWindow) dbHistory.shift();

    const m = freq ? freqToMidi(freq, a4) : null;
    const inCurrent = current && m !== null && clarity >= holdClarity
      && Math.abs(m - current.midi) < 0.5 + hysteresis;

    if (inCurrent) {
      unvoiced = 0;
      candidate = null;
      // Re-ataque = el nivel cayó respecto al pico de la nota (dipDb) y luego subió rápido
      // (retriggerDb dentro de la ventana). Un crescendo sin caída previa no cuenta.
      // Solo cuando toda la historia de nivel pertenece a esta nota.
      const reattack = retriggerDb > 0 && current.frames >= retriggerWindow
        && current.peakDb - current.valleyDb >= dipDb && db - recentMin >= retriggerDb;
      if (reattack) {
        const midi = current.midi;
        events.push(endNote(time));
        events.push(startNote(midi, time, [m], time, db));
      } else {
        current.pitches.push(m);
        current.lastVoiced = time;
        current.frames++;
        if (db > current.peakDb) { current.peakDb = db; current.valleyDb = db; }
        else current.valleyDb = Math.min(current.valleyDb, db);
      }
      return events;
    }

    // ¿Puede este cuadro aportar a una nota NUEVA?
    const onset = db - recentMin >= retriggerDb;
    let loudEnough;
    if (current) {
      loudEnough = onset || db >= current.peakDb - legatoRangeDb;
    } else {
      const mask = lastEnded ? lastEnded.peakDb - maskDb - maskDecayDb * (time - lastEnded.time) : -Infinity;
      loudEnough = onset || db >= Math.max(floorDb + startMarginDb, mask);
    }
    if (m !== null && clarity >= minClarity && loudEnough) {
      const n = Math.round(m);
      if (candidate && candidate.midi === n) {
        candidate.count++;
        candidate.pitches.push(m);
      } else {
        candidate = { midi: n, count: 1, start: time, pitches: [m] };
      }
      if (candidate.count >= attackFrames) {
        if (current) events.push(endNote(candidate.start));
        events.push(startNote(candidate.midi, candidate.start, candidate.pitches, time, db));
        candidate = null;
        unvoiced = 0;
        return events;
      }
    } else {
      candidate = null;
    }

    if (current) {
      unvoiced++;
      if (unvoiced >= releaseFrames) events.push(endNote(current.lastVoiced));
    }
    return events;
  }

  /** Cierra la nota que esté sonando (fin de archivo / stop). */
  function flush() {
    return current ? [endNote(current.lastVoiced)] : [];
  }

  function reset() {
    current = null; candidate = null; unvoiced = 0; floorDb = INITIAL_FLOOR_DB; lastTime = null; lastEnded = null; dbHistory.length = 0;
  }

  return { update, flush, reset, get current() { return current ? noteFromMidi(current.midi, { flats }) : null; } };
}
