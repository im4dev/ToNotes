// Teoría de pentagrama en clave de Sol y digitación de violín en 1ª posición.
// Módulo puro (sin DOM), compartido entre el renderizador de partitura y los tests.

const STEP_INDEX = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

// Posición en el pentagrama en clave de Sol (0 = Mi4 línea inferior, 4 = Si4 línea central, 8 = Fa5 línea superior).
export const SHARP_STAFF_POS = { F: 8, C: 5, G: 9, D: 6, A: 3, E: 7, B: 4 };
export const FLAT_STAFF_POS = { B: 4, E: 7, A: 3, D: 6, G: 2, C: 5, F: 1 };

const KEY_DEFS = [
  { names: ['do mayor', 'c major', 'la menor', 'a minor'], sharps: 0, flats: 0, label: 'Do mayor' },
  { names: ['sol mayor', 'g major', 'mi menor', 'e minor'], sharps: 1, flats: 0, label: 'Sol mayor (1♯)' },
  { names: ['re mayor', 'd major', 'si menor', 'b minor'], sharps: 2, flats: 0, label: 'Re mayor (2♯)' },
  { names: ['la mayor', 'a major', 'fa# menor', 'f# minor'], sharps: 3, flats: 0, label: 'La mayor (3♯)' },
  { names: ['mi mayor', 'e major', 'do# menor', 'c# minor'], sharps: 4, flats: 0, label: 'Mi mayor (4♯)' },
  { names: ['fa mayor', 'f major', 're menor', 'd minor'], sharps: 0, flats: 1, label: 'Fa mayor (1♭)' },
  { names: ['sib mayor', 'si bemol mayor', 'bb major', 'sol menor', 'g minor'], sharps: 0, flats: 2, label: 'Sol menor / Si♭ mayor (2♭)' },
  { names: ['mib mayor', 'mi bemol mayor', 'eb major', 'do menor', 'c minor'], sharps: 0, flats: 3, label: 'Mi♭ mayor / Do menor (3♭)' },
];

/** Normaliza una tonalidad ("Sol mayor", "La mayor", etc.) a su armadura. */
export function getKeySignature(keyName = '') {
  const norm = keyName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const def = KEY_DEFS.find((d) => d.names.some((n) => norm.startsWith(n))) ?? KEY_DEFS[0];
  const accidentals = {};
  const glyphs = [];
  for (let i = 0; i < def.sharps; i++) {
    const step = SHARP_ORDER[i];
    accidentals[step] = '#';
    glyphs.push({ step, type: '#', pos: SHARP_STAFF_POS[step] });
  }
  for (let i = 0; i < def.flats; i++) {
    const step = FLAT_ORDER[i];
    accidentals[step] = 'b';
    glyphs.push({ step, type: 'b', pos: FLAT_STAFF_POS[step] });
  }
  return {
    name: keyName || def.label,
    sharps: def.sharps,
    flats: def.flats,
    preferFlats: def.flats > 0,
    accidentals,
    glyphs,
  };
}

/** Posición diatónica en clave de Sol: Mi4 = 0, Fa4 = 1, Sol4 = 2, Si4 = 4, Fa5 = 8. */
export function staffPosition(step, octave) {
  return (octave - 4) * 7 + STEP_INDEX[step] - 2;
}

/** Fallback por MIDI cuando una nota no trae ortografía diatónica explícita. */
const MIDI_SHARP_SPELLING = [
  ['C', ''], ['C', '#'], ['D', ''], ['D', '#'], ['E', ''], ['F', ''],
  ['F', '#'], ['G', ''], ['G', '#'], ['A', ''], ['A', '#'], ['B', ''],
];
const MIDI_FLAT_SPELLING = [
  ['C', ''], ['D', 'b'], ['D', ''], ['E', 'b'], ['E', ''], ['F', ''],
  ['G', 'b'], ['G', ''], ['A', 'b'], ['A', ''], ['B', 'b'], ['B', ''],
];

export function noteSpelling(note, keySig) {
  if (note.step && note.octave !== undefined) {
    return { step: note.step, accidental: note.accidental ?? '', octave: note.octave };
  }
  const pc = ((note.midi % 12) + 12) % 12;
  const octave = Math.floor(note.midi / 12) - 1;
  const [step, accidental] = (keySig?.preferFlats ? MIDI_FLAT_SPELLING : MIDI_SHARP_SPELLING)[pc];
  return { step, accidental, octave };
}

/**
 * Resuelve las alteraciones visibles ('#', 'b', 'n', o '') para cada nota de un compás,
 * respetando la armadura y recordando alteraciones accidentales dentro del mismo compás.
 */
export function resolveMeasureAccidentals(measureNotes, keySig) {
  const active = new Map(); // `${step}${octave}` -> '#' | 'b' | ''
  return measureNotes.map((note) => {
    if (note.rest || note.midi == null) return '';
    const sp = noteSpelling(note, keySig);
    const id = `${sp.step}${sp.octave}`;
    const expected = active.has(id) ? active.get(id) : (keySig.accidentals[sp.step] ?? '');
    if (sp.accidental === expected) return '';
    active.set(id, sp.accidental);
    return sp.accidental === '' ? 'n' : sp.accidental;
  });
}

// ---------- Digitación de violín en 1ª posición ----------

export const VIOLIN_STRINGS = [
  { id: 'G', name: 'Sol', openMidi: 55, label: 'Sol (IV)', roman: 'IV' },
  { id: 'D', name: 'Re', openMidi: 62, label: 'Re (III)', roman: 'III' },
  { id: 'A', name: 'La', openMidi: 69, label: 'La (II)', roman: 'II' },
  { id: 'E', name: 'Mi', openMidi: 76, label: 'Mi (I)', roman: 'I' },
];

const STRING_BY_ID = Object.fromEntries(VIOLIN_STRINGS.map((s) => [s.id, s]));

const SEMI_TO_FINGER = {
  0: { finger: 0, label: '0', modifier: '', hint: 'Cuerda al aire' },
  1: { finger: 1, label: '1↓', modifier: 'low', hint: '1er dedo bajo (junto a la cejuela)' },
  2: { finger: 1, label: '1', modifier: '', hint: '1er dedo normal' },
  3: { finger: 2, label: '2↓', modifier: 'low', hint: '2º dedo bajo (pegado al 1º)' },
  4: { finger: 2, label: '2↑', modifier: 'high', hint: '2º dedo alto (pegado al 3º)' },
  5: { finger: 3, label: '3', modifier: '', hint: '3er dedo normal' },
  6: { finger: 3, label: '3↑', modifier: 'high', hint: '3er dedo alto (estirado)' },
  7: { finger: 4, label: '4', modifier: '', hint: '4º dedo (meñique)' },
  8: { finger: 4, label: '4↑', modifier: 'high', hint: '4º dedo estirado' },
};

/**
 * Devuelve cuerda y dedo en 1ª posición de violín para una nota MIDI (Sol3=55 .. Do6=84).
 * Respeta indicaciones explícitas de cuerda o dedo si vienen en la partitura (ej. Re4[f4,sG]).
 */
export function getViolinFingering(midi, { string: forcedString, finger: forcedFinger } = {}) {
  if (midi == null || midi < 55 || midi > 84) return null;

  let str = forcedString ? STRING_BY_ID[forcedString] : null;
  if (!str && forcedFinger === 4) {
    // Si la partitura pide 4º dedo sin especificar cuerda, elegimos la cuerda donde midi === open + 7
    str = VIOLIN_STRINGS.find((s) => midi - s.openMidi === 7) ?? null;
  }
  if (!str) {
    if (midi <= 61) str = STRING_BY_ID.G;
    else if (midi <= 68) str = STRING_BY_ID.D;
    else if (midi <= 75) str = STRING_BY_ID.A;
    else str = STRING_BY_ID.E;
  }

  const semi = midi - str.openMidi;
  const info = SEMI_TO_FINGER[semi];
  if (!info) return null;

  const finger = forcedFinger ?? info.finger;
  const label = forcedFinger != null && forcedFinger !== info.finger ? String(forcedFinger) : info.label;
  return {
    string: str.id,
    stringName: str.name,
    stringRoman: str.roman,
    finger,
    label,
    modifier: info.modifier,
    hint: info.hint,
    semitonesFromOpen: semi,
  };
}

/**
 * Mapa completo de la escala de Sol mayor en 1ª posición de violín (4 cuerdas).
 * Destaca el cambio de patrón: 2º dedo ALTO en Sol y Re (semitono 2–3),
 * y 2º dedo BAJO en La y Mi (semitono 1–2).
 */
export const G_MAJOR_FINGERBOARD = [
  {
    string: 'G',
    label: 'Cuerda Sol (IV)',
    pattern: '1 — 2·3',
    patternNote: '2º dedo ALTO (pegado al 3º)',
    semitoneAfterFinger: 2,
    notes: [
      { midi: 55, solfege: 'Sol3', letter: 'G3', finger: '0', degree: 'I', tonic: true },
      { midi: 57, solfege: 'La3', letter: 'A3', finger: '1', degree: 'II' },
      { midi: 59, solfege: 'Si3', letter: 'B3', finger: '2↑', degree: 'III', closeToNext: true },
      { midi: 60, solfege: 'Do4', letter: 'C4', finger: '3', degree: 'IV' },
      { midi: 62, solfege: 'Re4', letter: 'D4', finger: '4', degree: 'V', alt: true },
    ],
  },
  {
    string: 'D',
    label: 'Cuerda Re (III)',
    pattern: '1 — 2·3',
    patternNote: '2º dedo ALTO (Fa♯ pegado a Sol)',
    semitoneAfterFinger: 2,
    notes: [
      { midi: 62, solfege: 'Re4', letter: 'D4', finger: '0', degree: 'V' },
      { midi: 64, solfege: 'Mi4', letter: 'E4', finger: '1', degree: 'VI' },
      { midi: 66, solfege: 'Fa♯4', letter: 'F♯4', finger: '2↑', degree: 'VII', leading: true, closeToNext: true },
      { midi: 67, solfege: 'Sol4', letter: 'G4', finger: '3', degree: 'I', tonic: true },
      { midi: 69, solfege: 'La4', letter: 'A4', finger: '4', degree: 'II', alt: true },
    ],
  },
  {
    string: 'A',
    label: 'Cuerda La (II)',
    pattern: '1·2 — 3',
    patternNote: '¡Cambio! 2º dedo BAJO (Do pegado a Si)',
    semitoneAfterFinger: 1,
    notes: [
      { midi: 69, solfege: 'La4', letter: 'A4', finger: '0', degree: 'II' },
      { midi: 71, solfege: 'Si4', letter: 'B4', finger: '1', degree: 'III', closeToNext: true },
      { midi: 72, solfege: 'Do5', letter: 'C5', finger: '2↓', degree: 'IV' },
      { midi: 74, solfege: 'Re5', letter: 'D5', finger: '3', degree: 'V' },
      { midi: 76, solfege: 'Mi5', letter: 'E5', finger: '4', degree: 'VI', alt: true },
    ],
  },
  {
    string: 'E',
    label: 'Cuerda Mi (I)',
    pattern: '1·2 — 3',
    patternNote: '2º dedo BAJO (Sol pegado a Fa♯)',
    semitoneAfterFinger: 1,
    notes: [
      { midi: 76, solfege: 'Mi5', letter: 'E5', finger: '0', degree: 'VI' },
      { midi: 78, solfege: 'Fa♯5', letter: 'F♯5', finger: '1', degree: 'VII', leading: true, closeToNext: true },
      { midi: 79, solfege: 'Sol5', letter: 'G5', finger: '2↓', degree: 'I', tonic: true },
      { midi: 81, solfege: 'La5', letter: 'A5', finger: '3', degree: 'II' },
      { midi: 83, solfege: 'Si5', letter: 'B5', finger: '4', degree: 'III' },
    ],
  },
];
