// Nombres de notas → número MIDI. Acepta solfeo (Do4, Fa#4, Sib3) e inglés (C4, F#4, Bb3).

const PITCH_CLASS = { Do: 0, Re: 2, Mi: 4, Fa: 5, Sol: 7, La: 9, Si: 11, C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const STEP_LETTER = { Do: 'C', Re: 'D', Mi: 'E', Fa: 'F', Sol: 'G', La: 'A', Si: 'B', C: 'C', D: 'D', E: 'E', F: 'F', G: 'G', A: 'A', B: 'B' };
const NOTE_RE = /^(Do|Re|Mi|Fa|Sol|La|Si|[A-G])(#|b)?(-?\d)$/;

/** "Fa#4" → { midi: 66, step: 'F', accidental: '#', octave: 4 }. */
export function parseNoteDetails(text) {
  const m = NOTE_RE.exec(text.trim());
  if (!m) throw new Error(`Nota no reconocida: "${text}"`);
  const octave = Number(m[3]);
  const accidental = m[2] ?? '';
  const midi = (octave + 1) * 12 + PITCH_CLASS[m[1]] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0);
  return { midi, step: STEP_LETTER[m[1]], accidental, octave };
}

/** "Fa#4" → 66. Lanza un error con la nota original si no se reconoce. */
export function parseNote(text) {
  return parseNoteDetails(text).midi;
}

/** "Fa#4 Sol4 | La4" → [66, 67, 69] (ignora barras y comas). */
export const parseSequence = (text) => text.split(/[\s|,]+/).filter(Boolean).map(parseNote);
