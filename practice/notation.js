// Nombres de notas → número MIDI. Acepta solfeo (Do4, Fa#4, Sib3) e inglés (C4, F#4, Bb3).

const PITCH_CLASS = { Do: 0, Re: 2, Mi: 4, Fa: 5, Sol: 7, La: 9, Si: 11, C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE_RE = /^(Do|Re|Mi|Fa|Sol|La|Si|[A-G])(#|b)?(-?\d)$/;

/** "Fa#4" → 66. Lanza un error con la nota original si no se reconoce. */
export function parseNote(text) {
  const m = NOTE_RE.exec(text.trim());
  if (!m) throw new Error(`Nota no reconocida: "${text}"`);
  return (Number(m[3]) + 1) * 12 + PITCH_CLASS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** "Fa#4 Sol4 | La4" → [66, 67, 69] (ignora barras y comas). */
export const parseSequence = (text) => text.split(/[\s|,]+/).filter(Boolean).map(parseNote);
