// Modelo interno de partitura + importador del formato de texto.
//
// Todas las fuentes de partituras (texto hoy; MusicXML o IA más adelante) se convierten a este
// mismo modelo, así el seguidor y la interfaz no dependen de dónde vino la partitura.
//
// Formato de texto:
//
//   # comentario (al inicio de línea o tras un espacio; el # de Fa#4 es un sostenido)
//   título: Twinkle, Twinkle, Little Star
//   compositor: Tradicional
//   fuente: Melodía tradicional (dominio público)
//   tonalidad: La mayor
//   compás: 4/4
//   tempo: 100                      ← pulsos por minuto (el pulso es la figura del denominador)
//   La4 La4 Mi5 Mi5 | Fa#5 Fa#5 Mi5:2 |
//
// Notas en solfeo (Do4, Fa#4, Sib3) o en inglés (C4, F#4, Bb3). ":n" = duración en pulsos
// (1 por defecto; acepta 0.5 o 1/2). "R" o "-" = silencio. "|" = barra de compás.

import { parseNoteDetails } from './notation.js';

export class ScoreError extends Error {}

const HEADERS = {
  título: 'title', titulo: 'title', title: 'title',
  compositor: 'composer', composer: 'composer',
  fuente: 'source', source: 'source',
  tonalidad: 'key', key: 'key',
  compás: 'time', compas: 'time', time: 'time',
  tempo: 'tempo',
  sección: 'section', seccion: 'section', section: 'section',
  nivel: 'level', level: 'level',
  enfoque: 'focus', focus: 'focus',
  rango_tempo: 'tempoRange', tempo_objetivo: 'tempoRange', tempo_range: 'tempoRange',
  objetivo: 'goal', goal: 'goal',
  consejo: 'tips', tip: 'tips',
  arco: 'bowing', bowing: 'bowing',
  dinámica: 'dynamics', dinamica: 'dynamics', dynamics: 'dynamics',
};

const DYNAMICS_SET = new Set(['pp', 'p', 'mp', 'mf', 'f', 'ff', 'cresc', 'dim']);

function parseBeats(text, where) {
  const m = /^(\d+(?:\.\d+)?)(?:\/(\d+))?$/.exec(text);
  const v = m ? (m[2] ? Number(m[1]) / Number(m[2]) : Number(m[1])) : NaN;
  if (!(v > 0)) throw new ScoreError(`${where}: duración inválida ":${text}"`);
  return v;
}

function parseMarkings(raw, where) {
  const out = {};
  if (!raw) return out;
  for (const part of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (part === 'dn' || part === 'down' || part === '⊓') out.bow = 'down';
    else if (part === 'up' || part === '∨') out.bow = 'up';
    else if (part === '.' || part === 'stacc') out.articulation = 'staccato';
    else if (part === '>' || part === 'acc') out.articulation = 'accent';
    else if (part === '-' || part === 'ten') out.articulation = 'tenuto';
    else if (/^f[0-4]$/.test(part)) out.finger = Number(part[1]);
    else if (/^s[GDAE]$/.test(part)) out.string = part[1];
    else if (DYNAMICS_SET.has(part)) out.dynamic = part;
    else throw new ScoreError(`${where}: marca no reconocida "${part}"`);
  }
  return out;
}

/**
 * Convierte el texto de una partitura al modelo interno.
 * @returns {{ id, title, composer, source, key, time: [number, number], tempo: number,
 *   section: string, level: number|null, focus: string, tempoRange: [number, number]|null,
 *   goal: string, tips: string[], bowing: string, dynamics: string,
 *   notes: Array<{ index, midi: number|null, step?, accidental?, octave?, rest: boolean, beats,
 *     measure, beat, time, duration, slurStart?: boolean, slurEnd?: boolean, bow?: string,
 *     articulation?: string, finger?: number, string?: string, dynamic?: string }>,
 *   measures: Array<{ number, firstNote, time, beats }> }}
 *   midi = null en los silencios; time/duration en segundos; beat = posición dentro del compás.
 */
export function parseScore(text, { id } = {}) {
  const meta = {
    title: 'Sin título',
    composer: '',
    source: '',
    key: '',
    time: [4, 4],
    tempo: 100,
    section: 'repertorio',
    level: null,
    focus: '',
    tempoRange: null,
    goal: '',
    tips: [],
    bowing: '',
    dynamics: '',
  };
  const tokens = []; // { text, line } | { bar: true, line }
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/(^|\s)#.*$/, '').trim(); // '#' de comentario: al inicio o tras un espacio (Fa#4 no lo es)
    if (!line) return;
    const header = /^([a-záéíóú_]+)\s*:\s*(.+)$/i.exec(line);
    if (header && HEADERS[header[1].toLowerCase()]) {
      const key = HEADERS[header[1].toLowerCase()];
      const value = header[2].trim();
      if (key === 'time') {
        const m = /^(\d+)\s*\/\s*(\d+)$/.exec(value);
        if (!m) throw new ScoreError(`línea ${i + 1}: compás inválido "${value}" (usa por ejemplo 4/4)`);
        meta.time = [Number(m[1]), Number(m[2])];
      } else if (key === 'tempo') {
        meta.tempo = Number(value);
        if (!(meta.tempo > 0)) throw new ScoreError(`línea ${i + 1}: tempo inválido "${value}"`);
      } else if (key === 'level') {
        const lv = Number(value);
        if (!Number.isInteger(lv) || lv < 1 || lv > 5) throw new ScoreError(`línea ${i + 1}: nivel inválido "${value}"`);
        meta.level = lv;
      } else if (key === 'tempoRange') {
        const m = /^(\d+)\s*[-–]\s*(\d+)$/.exec(value);
        if (!m || Number(m[1]) <= 0 || Number(m[2]) < Number(m[1])) {
          throw new ScoreError(`línea ${i + 1}: rango_tempo inválido "${value}" (usa por ejemplo 60-120)`);
        }
        meta.tempoRange = [Number(m[1]), Number(m[2])];
      } else if (key === 'tips') {
        meta.tips.push(value);
      } else meta[key] = value;
      return;
    }
    // Las barras pueden venir pegadas a las notas ("Mi5:2|La4"): se separan antes de dividir.
    for (const t of line.replace(/\|/g, ' | ').split(/\s+/).filter(Boolean)) {
      tokens.push(t === '|' ? { bar: true, line: i + 1 } : { text: t, line: i + 1 });
    }
  });

  const secPerBeat = 60 / meta.tempo;
  const notes = [];
  const measures = [];
  let measure = 1, beat = 0, time = 0, firstNote = 0;
  const closeMeasure = (line) => {
    if (beat === 0) return; // barra repetida o al inicio
    measures.push({ number: measure, firstNote, time: time - beat * secPerBeat, beats: beat, line });
    measure++; beat = 0; firstNote = notes.length;
  };
  tokens.forEach((tok) => {
    if (tok.bar) return closeMeasure(tok.line);
    const where = `línea ${tok.line}, compás ${measure}`;
    let rawToken = tok.text;
    let slurStart = false;
    let slurEnd = false;
    if (rawToken.startsWith('(')) { slurStart = true; rawToken = rawToken.slice(1); }
    if (rawToken.endsWith(')')) { slurEnd = true; rawToken = rawToken.slice(0, -1); }

    let markingsRaw = '';
    const bracketMatch = /\[([^\]]+)\]$/.exec(rawToken);
    if (bracketMatch) {
      markingsRaw = bracketMatch[1];
      rawToken = rawToken.slice(0, bracketMatch.index);
    }
    const markings = parseMarkings(markingsRaw, where);

    const [name, dur] = rawToken.split(':');
    const beats = dur === undefined ? 1 : parseBeats(dur, where);
    const rest = name === 'R' || name === '-';
    let midi = null;
    let details = null;
    if (!rest) {
      try {
        details = parseNoteDetails(name);
        midi = details.midi;
      } catch {
        throw new ScoreError(`${where}: nota no reconocida "${name}"`);
      }
    }
    const noteObj = {
      index: notes.length,
      midi,
      rest,
      beats,
      measure,
      beat,
      time,
      duration: beats * secPerBeat,
      ...markings,
    };
    if (details) {
      noteObj.step = details.step;
      noteObj.accidental = details.accidental;
      noteObj.octave = details.octave;
    }
    if (slurStart) noteObj.slurStart = true;
    if (slurEnd) noteObj.slurEnd = true;

    notes.push(noteObj);
    beat += beats; time += beats * secPerBeat;
  });
  closeMeasure(tokens.at(-1)?.line ?? 0); // último compás sin barra final
  if (!notes.some((n) => !n.rest)) throw new ScoreError('la partitura no tiene notas');

  // Cada compás debe sumar lo que indica el compás; se permiten anacrusa (el primero, más
  // corto) y un último compás incompleto.
  const full = meta.time[0];
  measures.forEach((m, i) => {
    const short = m.beats < full - 1e-6;
    const ok = Math.abs(m.beats - full) < 1e-6 || (short && (i === 0 || i === measures.length - 1));
    if (!ok) throw new ScoreError(`compás ${m.number} (línea ${m.line}): suma ${+m.beats.toFixed(3)} pulsos y debería sumar ${full} (${meta.time.join('/')})`);
    delete m.line;
  });

  return { id: id ?? slug(meta.title), ...meta, notes, measures };
}

function slug(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Solo las notas que se tocan (sin silencios), en orden. */
export const playable = (score) => score.notes.filter((n) => !n.rest);
