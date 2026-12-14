// Convierte la secuencia de cuadros (frecuencia por cuadro) en eventos de nota:
// noteon / noteoff, con duración, frecuencia mediana y desviación en cents.
//
// Reglas principales:
//  - Histéresis de claridad: empezar una nota exige claridad alta (minClarity);
//    mantenerla solo exige holdClarity. Así las colas que se debilitan no se parten.
//  - Piso de ruido adaptativo (medido solo en cuadros sin tono): sin nota sonando, solo
//    arranca una nota si el nivel supera ese piso en startMarginDb.
//  - Legato: con una nota sonando, se puede cambiar a otra sin ataque nuevo solo si el
//    nivel sigue cerca del pico de la nota actual (legatoRangeDb).
//  - Enmascaramiento: justo después de terminar una nota, su cola (que puede resonar y
//    batir varios segundos) no puede iniciar notas nuevas salvo que haya un ataque real.
//  - Re-ataque: una subida brusca de nivel en la misma nota la cuenta otra vez.

import { freqToMidi, midiToFreq, noteFromMidi } from './notes.js';
import { computeNoteMetrics } from './metrics.js';

/**
 * @param {object} [opts]
 * @param {number} [opts.minClarity=0.8]   claridad para empezar una nota
 * @param {number} [opts.holdClarity=0.6]   claridad para mantener una nota que ya suena
 * @param {number} [opts.attackFrames=3]    cuadros consecutivos para confirmar una nota nueva
 * @param {number} [opts.releaseFrames=5]   cuadros sin tono para cerrar la nota
 * @param {number} [opts.hysteresis=0.2]    semitonos extra de tolerancia (vibrato, bends)
 * @param {number} [opts.startMarginDb=10]  dB sobre el piso de ruido para iniciar una nota
 * @param {number} [opts.floorRiseDb=6]     dB/s a los que el piso de ruido puede subir
 * @param {number} [opts.legatoRangeDb=20]  rango bajo el pico de la nota actual en el que se acepta un cambio legato
 * @param {number} [opts.maskDb=12]         tras terminar una nota, otra nueva sin ataque debe sonar a menos de maskDb de su pico…
 * @param {number} [opts.maskDecayDb=10]    …umbral que baja maskDecayDb por segundo (evita notas falsas en colas que resuenan)
 * @param {number} [opts.retriggerDb=8]     subida rápida de nivel (vs. mínimo reciente) que cuenta como ataque; 0 = desactivado
 * @param {number} [opts.dipDb=6]         caída mínima desde el pico de la nota antes de un re-ataque
 * @param {number} [opts.retriggerWindow=4] cuadros de historia para medir ese mínimo
 * @param {number} [opts.softRetriggerDb=3] subida menor que también cuenta como ataque si la claridad…
 * @param {number} [opts.recoverDb=5]     c) valle rápido: tras caer dipDb bajo el pico reciente, el nivel se
 *   recupera recoverDb en menos de valleyRecover s (cambio de arco, re-articulación); 0 = desactivado
 * @param {number} [opts.shallowDipDb=4]  un valle más leve (≥ shallowDipDb) también cuenta si en su fondo la
 *   claridad cae ≥ clarityDrop: el arco re-articula la cuerda; el vibrato mueve el volumen sin bajar la claridad
 * @param {number} [opts.clarityDrop=0.03]
 * @param {number} [opts.valleyWindow=0.3]  segundos de historia para buscar ese valle
 * @param {number} [opts.valleyRecover=0.15] tiempo máximo entre el fondo del valle y la recuperación
 * @param {number} [opts.harmonicFrames=0] cuadros extra para confirmar una nota que es armónico exacto (×2..×8)
 *   de la que suena o acaba de sonar: si el parlante o el micrófono debilitan la fundamental, el detector
 *   puede saltar momentáneamente a un armónico (p. ej. Re4 → Re6)
 * @param {number} [opts.legatoClarityMargin=0.05] un cambio legato SIN ataque debe alcanzar una claridad de al
 *   menos (mediana de la nota actual − margen); si no, es un salto espurio del detector (p. ej. Re4 → Sol5 a
 *   claridad 0.87 en una nota que suena a 0.98) y la nota actual sigue sonando…
 * @param {number} [opts.legatoClarityHold=0.25] …salvo que el candidato se sostenga este tiempo (s)
 * @param {number} [opts.ghostFrames=0]   cuadros extra para confirmar una nota que es subarmónico exacto
 *   de la que suena (en un cambio brusco la ventana mezcla ambas y YIN encuentra su período común:
 *   una nota "fantasma" 1–3 octavas abajo que dura lo que tarda la ventana en renovarse)
 * @param {number} [opts.dipClarity=0.75]   …cayó bajo este valor en la ventana reciente (la onda nueva
 *   llega desfasada respecto a la anterior: típico al repetir una nota rápido, sin tiempo a que se apague)
 */
export function createNoteTracker({
  minClarity = 0.8,
  holdClarity = 0.6,
  attackFrames = 3,
  releaseFrames = 5,
  hysteresis = 0.2,
  startMarginDb = 10,
  floorRiseDb = 6,
  legatoRangeDb = 20,
  maskDb = 12,
  maskDecayDb = 10,
  retriggerDb = 8,
  dipDb = 6,
  retriggerWindow = 4,
  softRetriggerDb = 3,
  dipClarity = 0.75,
  ghostFrames = 0,
  harmonicFrames = 0,
  legatoClarityMargin = 0.05,
  legatoClarityHold = 0.25,
  recoverDb = 4,
  shallowDipDb = 4,
  clarityDrop = 0.03,
  valleyWindow = 0.3,
  valleyRecover = 0.15,
  a4 = 440,
  flats = false,
} = {}) {
  let current = null;   // nota sonando
  let candidate = null; // posible nota nueva aún no confirmada
  let unvoiced = 0;
  const STABLE_CLARITY = 0.9; // una nota "asentada" antes de que una caída de claridad cuente como ataque
  const INITIAL_FLOOR_DB = -90; // desde aquí baja al instante o sube despacio
  let floorDb = INITIAL_FLOOR_DB;
  let lastTime = null;
  let lastEnded = null; // { time, peakDb } de la última nota terminada
  let lastStart = null; // inicio de la nota anterior para calcular IOI
  const attHistory = []; // niveles de ataque recientes (para medir subidas bruscas)
  const clarityHistory = []; // claridades recientes (una caída marca el cambio de onda de un ataque)

  function startNote(midi, start, series, time, db, att, clarity, cause) {
    // peakBefore / clarityBefore = máximos de la nota SIN contar los últimos retriggerWindow
    // cuadros (recentAtt / recentClarity). Así un ataque que sube en varios cuadros no borra
    // la caída que lo precede, y la claridad que se recupera tras un ataque no parece otro.
    const articulation = cause === 'legato' ? 'legato' : cause === 'inicio' ? 'attack' : 'reattack';
    const gapBeforeMs = cause === 'inicio'
      ? (lastEnded ? Math.max(0, (start - lastEnded.time) * 1000) : null)
      : 0;
    const ioi = lastStart !== null ? Math.max(0, start - lastStart) : null;
    lastStart = start;
    current = {
      midi, start, pitches: series.pitches, times: series.times, dbs: series.dbs,
      allClarities: series.clarities, lastVoiced: time, frames: series.pitches.length,
      peakDb: Math.max(db, ...series.dbs), peakBefore: -Infinity, recentAtt: [att],
      clarityBefore: 0, recentClarity: [clarity],
      clarities: [clarity], // últimas claridades de la nota (para su mediana)
      levels: [], // { t, att, clarity } de los últimos valleyWindow s (sin el cuadro actual)
      cause, articulation, gapBeforeMs, ioi,
    };
    // cause: qué regla creó la nota (diagnóstico): inicio | legato | reataque | claridad | valle | valle-leve
    return { type: 'noteon', time: start, cause, ...noteFromMidi(midi, { flats }) };
  }

  function median(arr) {
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[sorted.length >> 1];
  }

  function medianPitch(note) {
    const sorted = [...note.pitches].sort((a, b) => a - b);
    return sorted[sorted.length >> 1];
  }

  /** ¿La distancia d (semitonos) corresponde a una razón entera k = 2..8? */
  function integerRatio(d) {
    for (let k = 2; k <= 8; k++) if (Math.abs(d - 12 * Math.log2(k)) < 0.35) return true;
    return false;
  }

  /** Cuadros extra que necesita un candidato m según su relación con la nota actual o la anterior. */
  function extraFrames(m, time) {
    if (current) {
      const ref = medianPitch(current);
      if (integerRatio(ref - m)) return ghostFrames;     // subarmónico: mezcla de dos notas
      if (integerRatio(m - ref)) return harmonicFrames;  // armónico: fundamental debilitada
    } else if (lastEnded && time - lastEnded.time < 0.3 && integerRatio(m - lastEnded.pitch)) {
      return harmonicFrames;
    }
    return 0;
  }

  /**
   * Fondo de un valle rápido dentro de la nota ({ t, cause }), o null. El valle cuenta si el nivel se
   * recuperó recoverDb en menos de valleyRecover s y la caída fue profunda (≥ dipDb), o leve
   * (≥ shallowDipDb) con una caída de claridad en el fondo (re-articulación, no vibrato).
   */
  function findValley(note, time, att) {
    const lv = note.levels;
    let vi = -1;
    for (let i = 0; i < lv.length; i++) if (vi < 0 || lv[i].att < lv[vi].att) vi = i;
    if (vi <= 0) return null; // sin nada antes del mínimo: es el propio ataque inicial
    const v = lv[vi];
    if (att - v.att < recoverDb || time - v.t > valleyRecover) return null;
    let before = -Infinity, clarBefore = 0;
    for (let i = 0; i < vi; i++) { before = Math.max(before, lv[i].att); clarBefore = Math.max(clarBefore, lv[i].clarity); }
    const dip = before - v.att;
    if (dip >= dipDb) return { t: v.t, cause: 'valle' };
    let clarAtValley = v.clarity;
    for (let i = Math.max(0, vi - 1); i <= Math.min(lv.length - 1, vi + 1); i++) clarAtValley = Math.min(clarAtValley, lv[i].clarity);
    return dip >= shallowDipDb && clarBefore - clarAtValley >= clarityDrop ? { t: v.t, cause: 'valle-leve' } : null;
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
      cause: current.cause,
      metrics: computeNoteMetrics({
        medianMidi: median,
        times: current.times,
        pitches: current.pitches,
        dbs: current.dbs,
        clarities: current.allClarities,
        peakDb: current.peakDb,
        articulation: current.articulation,
        gapBeforeMs: current.gapBeforeMs,
        ioi: current.ioi,
      }),
    };
    lastEnded = { time, peakDb: current.peakDb, pitch: median };
    current = null;
    return ev;
  }

  /**
   * @param {{time:number, freq:number|null, clarity:number, db:number, attackDb?:number}} frame
   *   db = nivel de toda la ventana (piso de ruido, legato); attackDb = nivel de corto plazo
   *   para detectar ataques (si falta, se usa db).
   * @returns {Array<object>} eventos generados por este cuadro (normalmente ninguno)
   */
  function update({ time, freq, clarity, db: rawDb, attackDb: rawAtt = rawDb }) {
    const events = [];
    const db = Math.max(-120, rawDb); // el silencio digital da -Infinity
    const att = Math.max(-120, rawAtt);
    // Piso de ruido: baja de inmediato y sube despacio, pero SOLO en cuadros sin tono claro.
    // Si subiera también con música, en una obra continua (sin silencios) alcanzaría el nivel
    // de la propia música y ya ninguna nota nueva podría superarlo.
    const dt = lastTime === null ? 0 : Math.max(0, time - lastTime);
    lastTime = time;
    const tonal = freq && clarity >= holdClarity;
    floorDb = Math.min(db, tonal ? floorDb : floorDb + floorRiseDb * dt);
    const recentMin = attHistory.length ? Math.min(...attHistory) : att;
    attHistory.push(att);
    if (attHistory.length > retriggerWindow) attHistory.shift();
    const recentClarityMin = clarityHistory.length ? Math.min(...clarityHistory) : 1;
    clarityHistory.push(clarity);
    if (clarityHistory.length > retriggerWindow) clarityHistory.shift();

    const m = freq ? freqToMidi(freq, a4) : null;
    const inCurrent = current && m !== null && clarity >= holdClarity
      && Math.abs(m - current.midi) < 0.5 + hysteresis;

    if (inCurrent) {
      unvoiced = 0;
      candidate = null;
      // Re-ataque (solo cuando toda la historia reciente pertenece a esta nota):
      //  a) el nivel cayó dipDb bajo el pico previo de la nota y luego subió retriggerDb, o
      //  b) subió al menos softRetriggerDb justo después de una caída de claridad (onda nueva), o
      //  c) hubo un valle rápido: cayó y se recuperó en poco tiempo (cambio de arco en legato).
      // Un crescendo sin caída previa ni cambio de onda no cuenta.
      const rise = att - recentMin;
      const settled = current.frames >= retriggerWindow;
      const byLevel = retriggerDb > 0 && settled && current.peakBefore - recentMin >= dipDb && rise >= retriggerDb;
      const byClarity = retriggerDb > 0 && settled && !byLevel
        && current.clarityBefore >= STABLE_CLARITY && recentClarityMin < dipClarity && rise >= softRetriggerDb;
      const valley = !byLevel && !byClarity && recoverDb > 0 && settled ? findValley(current, time, att) : null;
      if (byLevel || byClarity || valley) {
        const midi = current.midi;
        const at = valley ? valley.t : time; // en un valle, la nota nueva empieza en su fondo
        const cause = valley ? valley.cause : byLevel ? 'reataque' : 'claridad';
        events.push(endNote(at));
        events.push(startNote(midi, at, { pitches: [m], times: [time], dbs: [att], clarities: [clarity] }, time, db, att, clarity, cause));
      } else {
        current.pitches.push(m);
        current.times.push(time);
        current.dbs.push(att);
        current.allClarities.push(clarity);
        current.clarities.push(clarity);
        if (current.clarities.length > 60) current.clarities.shift();
        current.lastVoiced = time;
        current.frames++;
        current.peakDb = Math.max(current.peakDb, db);
        current.recentAtt.push(att);
        if (current.recentAtt.length > retriggerWindow) {
          current.peakBefore = Math.max(current.peakBefore, current.recentAtt.shift());
        }
        current.recentClarity.push(clarity);
        if (current.recentClarity.length > retriggerWindow) {
          current.clarityBefore = Math.max(current.clarityBefore, current.recentClarity.shift());
        }
        current.levels.push({ t: time, att, clarity });
        while (current.levels.length && current.levels[0].t < time - valleyWindow) current.levels.shift();
      }
      return events;
    }

    // ¿Puede este cuadro aportar a una nota NUEVA?
    const onset = att - recentMin >= retriggerDb;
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
        candidate.times.push(time);
        candidate.dbs.push(att);
        candidate.clarities.push(clarity);
        candidate.maxClarity = Math.max(candidate.maxClarity, clarity);
        candidate.sawOnset ||= onset;
      } else {
        candidate = {
          midi: n, count: 1, start: time, pitches: [m], times: [time], dbs: [att], clarities: [clarity],
          maxClarity: clarity, sawOnset: onset,
        };
      }
      const blocked = current && !candidate.sawOnset && time - candidate.start < legatoClarityHold
        && candidate.maxClarity < median(current.clarities) - legatoClarityMargin;
      if (blocked) return events; // salto dudoso: la nota actual sigue viva mientras se decide
      if (candidate.count >= attackFrames + extraFrames(m, time)) {
        const cause = current ? 'legato' : 'inicio';
        if (current) events.push(endNote(candidate.start));
        events.push(startNote(candidate.midi, candidate.start, candidate, time, db, att, clarity, cause));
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
    current = null; candidate = null; unvoiced = 0; floorDb = INITIAL_FLOOR_DB; lastTime = null; lastEnded = null; lastStart = null; attHistory.length = 0; clarityHistory.length = 0;
  }

  return { update, flush, reset, get current() { return current ? noteFromMidi(current.midi, { flats }) : null; } };
}
