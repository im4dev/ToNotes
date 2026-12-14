// Biblioteca inicial de partituras (formato de texto de score.js).
//
// Las piezas del Suzuki libro 1 usan las MELODÍAS TRADICIONALES (dominio público), transcritas
// para este proyecto en las tonalidades habituales de violín. No reproducen la edición Suzuki.
// Pendiente: validarlas nota por nota contra el libro.

import { parseScore } from './score.js';

export const LIBRARY_TEXT = {
  twinkle: `
título: Twinkle, Twinkle, Little Star (tema)
compositor: Tradicional
fuente: Melodía tradicional (dominio público) · Suzuki libro 1, n.º 1
tonalidad: La mayor
compás: 4/4
tempo: 100
La4 La4 Mi5 Mi5 | Fa#5 Fa#5 Mi5:2 | Re5 Re5 Do#5 Do#5 | Si4 Si4 La4:2 |
Mi5 Mi5 Re5 Re5 | Do#5 Do#5 Si4:2 | Mi5 Mi5 Re5 Re5 | Do#5 Do#5 Si4:2 |
La4 La4 Mi5 Mi5 | Fa#5 Fa#5 Mi5:2 | Re5 Re5 Do#5 Do#5 | Si4 Si4 La4:2 |
`,
  'lightly-row': `
título: Lightly Row
compositor: Tradicional (canción popular alemana)
fuente: Melodía tradicional (dominio público) · Suzuki libro 1, n.º 2
tonalidad: La mayor
compás: 4/4
tempo: 100
Mi5 Do#5 Do#5:2 | Re5 Si4 Si4:2 | La4 Si4 Do#5 Re5 | Mi5 Mi5 Mi5:2 |
Mi5 Do#5 Do#5:2 | Re5 Si4 Si4:2 | La4 Do#5 Mi5 Mi5 | Do#5:4 |
Si4 Si4 Si4 Si4 | Si4 Do#5 Re5:2 | Do#5 Do#5 Do#5 Do#5 | Do#5 Re5 Mi5:2 |
Mi5 Do#5 Do#5:2 | Re5 Si4 Si4:2 | La4 Do#5 Mi5 Mi5 | La4:4 |
`,
  'song-of-the-wind': `
título: Song of the Wind
compositor: Tradicional (canción popular alemana)
fuente: Melodía tradicional (dominio público) · Suzuki libro 1, n.º 3
tonalidad: La mayor
compás: 4/4
tempo: 100
La4 Si4 Do#5 Re5 | Mi5 Mi5 Mi5:2 | Fa#5 Re5 La5 Fa#5 | Mi5:2 R:2 |
Fa#5 Re5 La5 Fa#5 | Mi5:2 R:2 | Re5 Re5 Re5 Re5 | Do#5 Do#5 Do#5 Do#5 |
Si4 Si4 Si4 Si4 | La4:2 R:2 |
`,
  'himno-alegria': `
título: Himno a la alegría
compositor: L. van Beethoven
fuente: Sinfonía n.º 9 (dominio público) · pieza de prueba
tonalidad: Re mayor
compás: 4/4
tempo: 100
Fa#4 Fa#4 Sol4 La4 | La4 Sol4 Fa#4 Mi4 | Re4 Re4 Mi4 Fa#4 | Fa#4:1.5 Mi4:0.5 Mi4:2 |
Fa#4 Fa#4 Sol4 La4 | La4 Sol4 Fa#4 Mi4 | Re4 Re4 Mi4 Fa#4 | Mi4:1.5 Re4:0.5 Re4:2 |
Mi4 Mi4 Fa#4 Re4 | Mi4 Fa#4:0.5 Sol4:0.5 Fa#4 Re4 | Mi4 Fa#4:0.5 Sol4:0.5 Fa#4 Mi4 | Re4 Mi4 La3:2 |
Fa#4 Fa#4 Sol4 La4 | La4 Sol4 Fa#4 Mi4 | Re4 Re4 Mi4 Fa#4 | Mi4:1.5 Re4:0.5 Re4:2 |
`,
};

/** Todas las piezas de la biblioteca, ya convertidas al modelo interno. */
export const LIBRARY = Object.entries(LIBRARY_TEXT).map(([id, text]) => parseScore(text, { id }));
