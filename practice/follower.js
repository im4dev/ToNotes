// Seguidor de partitura: compara las notas que toca el alumno contra las esperadas.
//
// No conoce el motor: recibe eventos { midi, time, duration } (del motor, de un teclado MIDI…)
// y devuelve qué pasó. Por ahora sigue el ritmo del alumno (tempo libre); el modo de tempo fijo
// se agregará sobre este mismo modelo.
//
// Modos:
//  - 'corrida':  cuenta los errores y sigue adelante.
//  - 'practica': ante un error retrocede al inicio del compás que está ~rewindSeconds antes y
//                espera a que el alumno vuelva a empezar desde ahí.

import { playable } from './score.js';

/**
 * @param {object} score  partitura en el modelo interno (score.js)
 * @param {object} [opts]
 * @param {'corrida'|'practica'} [opts.mode='corrida']
 * @param {boolean} [opts.octaveEquivalent=true] la misma nota en otra octava cuenta como acierto
 *   (compensa los saltos del detector a armónicos, p. ej. Re4 → Re6)
 * @param {number} [opts.minWrongDuration=0.12] s que debe sonar una nota equivocada para ser error
 * @param {number} [opts.lookahead=2]    cuántas notas puede saltarse el alumno y seguir (corrida)
 * @param {number} [opts.rewindSeconds=2] cuánta música repetir tras un error (práctica)
 * @param {number} [opts.restartDelay=0.5] s tras un retroceso en los que se ignora lo que siga sonando
 * @param {boolean} [opts.lenientRepeats=true] tolerancia a dos límites del detector con notas repetidas:
 *   si vuelve a sonar la nota recién aceptada (el detector partió una nota larga) se ignora, y si la
 *   nota "saltada" repite la anterior (Re Re fundidas en una) se da por tocada. Mientras no se evalúe
 *   el ritmo, esto no oculta errores de altura.
 */
export function createFollower(score, {
  mode = 'corrida',
  octaveEquivalent = true,
  minWrongDuration = 0.12,
  lookahead = 2,
  rewindSeconds = 2,
  restartDelay = 0.5,
  lenientRepeats = true,
} = {}) {
  const targets = playable(score);
  // Índice en targets de la primera nota tocable de cada compás.
  const firstTargetOfMeasure = new Map();
  targets.forEach((t, i) => { if (!firstTargetOfMeasure.has(t.measure)) firstTargetOfMeasure.set(t.measure, i); });

  let status, index, results, pending, rewoundAt, extras, errorCount, firstTime, lastTime;
  function reset() {
    status = 'listo';      // listo → siguiendo ⇄ esperando (práctica) → terminado
    index = 0;             // próxima nota esperada (en targets)
    results = targets.map(() => ({ status: 'pendiente', errors: 0, played: null }));
    pending = null;        // nota equivocada (o salto) que aún no dura lo suficiente para decidir
    rewoundAt = null;
    extras = 0;            // notas equivocadas de más sobre una nota ya marcada como error (corrida)
    errorCount = 0;
    firstTime = lastTime = null;
  }
  reset();

  const matches = (midi, t) => midi === t.midi || (octaveEquivalent && (midi - t.midi) % 12 === 0);

  /** ¿La nota i repite exactamente a la anterior? (candidata a fundirse con ella en el detector) */
  const isRepeat = (i) => i > 0 && targets[i].midi === targets[i - 1].midi;

  function accept(i, midi, out, inferred = false) {
    const r = results[i];
    r.status = r.status === 'error' && mode === 'corrida' ? 'error' : 'acierto'; // en corrida el error queda
    r.played = midi;
    out.push({ type: 'acierto', index: i, midi, octava: midi !== null && midi !== targets[i].midi, corregida: r.errors > 0, inferida: inferred });
    index = i + 1;
    pending = null;
    if (index >= targets.length) {
      status = 'terminado';
      out.push({ type: 'fin', summary: summary() });
    }
  }

  function markError(i, kind, played, out) {
    const r = results[i];
    if (mode === 'corrida' && r.status === 'error') { extras++; return false; } // ya contada
    r.status = kind === 'saltada' && mode === 'corrida' ? 'saltada' : 'error';
    r.errors++;
    errorCount++;
    out.push({ type: 'error', kind, index: i, expected: targets[i].midi, played });
    return true;
  }

  function rewind(fromIndex, time, out) {
    const target = targets[fromIndex].time - rewindSeconds;
    let measure = targets[0].measure;
    for (const m of score.measures) if (m.time <= target + 1e-9 && firstTargetOfMeasure.has(m.number)) measure = m.number;
    const to = Math.min(fromIndex, firstTargetOfMeasure.get(measure));
    for (let k = to; k < fromIndex; k++) results[k].status = 'pendiente'; // hay que volver a tocarlas
    index = to;
    status = 'esperando';
    rewoundAt = time;
    pending = null;
    out.push({ type: 'retroceso', from: fromIndex, to, measure });
  }

  /** Empieza una nota. */
  function noteOn({ midi, time }) {
    const out = [];
    if (status === 'terminado') return out;
    firstTime ??= time;
    lastTime = time;
    const expected = targets[index];

    if (status === 'listo' || status === 'esperando') {
      // Solo la nota de (re)inicio cuenta; lo demás es afinar o la inercia tras un retroceso.
      if (status === 'esperando' && time < rewoundAt + restartDelay) return out;
      if (!matches(midi, expected)) return out;
      if (status === 'esperando') out.push({ type: 'continuar', index });
      status = 'siguiendo';
      accept(index, midi, out);
      return out;
    }

    if (matches(midi, expected)) { accept(index, midi, out); return out; }

    // Vuelve a sonar la nota recién aceptada: el detector partió una nota larga (o re-articuló).
    if (lenientRepeats && index > 0 && matches(midi, targets[index - 1])) return out;

    // ¿Es una de las notas siguientes (se saltó algunas)? Igual que una equivocada, se decide
    // cuando dure minWrongDuration: un roce o un salto breve del detector no debe saltar notas.
    let skipTo = 0;
    for (let j = 1; j <= lookahead && index + j < targets.length; j++) {
      if (matches(midi, targets[index + j])) { skipTo = j; break; }
    }
    pending = { midi, start: time, skipTo };
    return out;
  }

  /** La nota pendiente duró lo suficiente: es un salto o una nota equivocada. */
  function resolvePending(time, out) {
    const p = pending;
    pending = null;
    if (p.skipTo) {
      // Notas "saltadas" que solo repiten a la anterior: el detector las fundió, se dan por tocadas.
      const from = index;
      const merged = lenientRepeats && Array.from({ length: p.skipTo }, (_, j) => from + j).every(isRepeat);
      if (merged) {
        for (let k = from; k < from + p.skipTo; k++) accept(k, null, out, true);
        accept(from + p.skipTo, p.midi, out);
      } else if (mode === 'practica') {
        markError(index, 'saltada', p.midi, out);
        rewind(index, time, out);
      } else {
        // Las ya marcadas como equivocadas fueron sustituidas (tocó otra nota en su lugar), no saltadas.
        for (let k = index; k < index + p.skipTo; k++) if (results[k].status !== 'error') markError(k, 'saltada', null, out);
        accept(index + p.skipTo, p.midi, out);
      }
    } else if (markError(index, 'equivocada', p.midi, out) && mode === 'practica') {
      rewind(index, time, out);
    }
  }

  /** Termina una nota. */
  function noteOff({ midi, time, duration }) {
    const out = [];
    if (pending && pending.midi === midi) {
      if (duration >= minWrongDuration) resolvePending(time, out);
      else pending = null; // demasiado corta: ruido del detector o un roce
    } else if (lenientRepeats && status === 'siguiendo' && index > 0 && matches(midi, targets[index - 1])) {
      // Final de la pieza con notas repetidas fundidas (… Re4 Re4): no llegará otra nota que lo
      // confirme, así que al terminar la última nota tocada se dan por tocadas sus repeticiones.
      let k = index;
      while (k < targets.length && isRepeat(k)) k++;
      if (k === targets.length) for (let i = index; i < targets.length; i++) accept(i, null, out, true);
    }
    return out;
  }

  /** Avance del reloj (llamar periódicamente): convierte en error una nota equivocada sostenida. */
  function tick(time) {
    const out = [];
    if (pending && time - pending.start >= minWrongDuration) resolvePending(time, out);
    return out;
  }

  function summary() {
    const count = (s, pred = () => true) => results.filter((r) => r.status === s && pred(r)).length;
    const firstTry = count('acierto', (r) => r.errors === 0);
    const trouble = results
      .map((r, i) => ({ index: i, midi: targets[i].midi, measure: targets[i].measure, errors: r.errors }))
      .filter((x) => x.errors > 0)
      .sort((a, b) => b.errors - a.errors || a.index - b.index)
      .slice(0, 5);
    return {
      total: targets.length,
      firstTry,                                   // bien a la primera
      corrected: count('acierto', (r) => r.errors > 0), // falladas y luego bien (práctica)
      wrong: count('error'),                      // equivocadas (corrida)
      skipped: count('saltada'),                  // saltadas (corrida)
      errors: errorCount,                         // errores totales
      extras,
      accuracy: targets.length ? firstTry / targets.length : 0,
      trouble,                                    // notas que más fallaron
      seconds: firstTime === null ? 0 : lastTime - firstTime,
    };
  }

  return {
    noteOn, noteOff, tick, reset, summary,
    targets,
    get state() {
      return { status, index, expected: targets[index] ?? null, results, mode };
    },
  };
}
