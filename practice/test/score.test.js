import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScore, playable, ScoreError } from '../score.js';
import { parseNote } from '../notation.js';
import { LIBRARY } from '../library.js';

test('notas en solfeo e inglés', () => {
  assert.equal(parseNote('La4'), 69);
  assert.equal(parseNote('A4'), 69);
  assert.equal(parseNote('Fa#4'), 66);
  assert.equal(parseNote('Sib3'), 58);
  assert.equal(parseNote('Do-1'), 0);
  assert.throws(() => parseNote('H4'), /no reconocida/);
});

test('cabecera, compases, duraciones y tiempos', () => {
  const s = parseScore(`
    título: Prueba
    compás: 3/4
    tempo: 120          # 0.5 s por pulso
    Do4 Re4 Mi4 | Fa4:2 R | Sol4:1/2 La4:0.5 Si4:2 |
  `);
  assert.equal(s.title, 'Prueba');
  assert.equal(s.id, 'prueba');
  assert.deepEqual(s.time, [3, 4]);
  assert.equal(s.notes.length, 8);
  assert.equal(s.measures.length, 3);
  assert.equal(playable(s).length, 7);
  const fa = s.notes[3];
  assert.deepEqual([fa.midi, fa.beats, fa.measure, fa.beat, fa.time, fa.duration], [65, 2, 2, 0, 1.5, 1]);
  assert.equal(s.notes[4].rest, true);
  assert.deepEqual([s.notes[5].time, s.notes[5].beats], [3, 0.5]);
  assert.deepEqual(s.measures.map((m) => [m.number, m.firstNote, m.time]), [[1, 0, 0], [2, 3, 1.5], [3, 5, 3]]);
});

test('el # de un sostenido no es un comentario', () => {
  const s = parseScore('# pieza de prueba\nFa#4 Do#5 # esto sí es comentario\nSol#4 La4');
  assert.deepEqual(playable(s).map((n) => n.midi), [66, 73, 68, 69]);
});

test('barras pegadas a las notas', () => {
  const s = parseScore('compás: 2/4\nDo4 Re4|Mi4:2|');
  assert.equal(s.measures.length, 2);
});

test('anacrusa y último compás incompleto se permiten', () => {
  const s = parseScore('compás: 4/4\nSol4 | Do5 Re5 Mi5 Fa5 | Sol5:3 |');
  assert.deepEqual(s.measures.map((m) => m.beats), [1, 4, 3]);
});

test('errores con mensajes claros', () => {
  assert.throws(() => parseScore('compás: 4/4\nDo4 Re4 Mi4 Fa4 | Sol4 La4 Si4 Do5 Re5 | Do4:4'), (e) => e instanceof ScoreError && /compás 2 .* suma 5 pulsos y debería sumar 4/.test(e.message));
  assert.throws(() => parseScore('Do4 Rx4'), /nota no reconocida "Rx4"/);
  assert.throws(() => parseScore('Do4:0'), /duración inválida/);
  assert.throws(() => parseScore('compás: cuatro\nDo4'), /compás inválido/);
  assert.throws(() => parseScore('R:4'), /no tiene notas/);
});

test('todas las piezas de la biblioteca son válidas', () => {
  for (const s of LIBRARY) {
    assert.ok(playable(s).length >= 20, `${s.id}: pocas notas`);
    assert.ok(s.title && s.tempo && s.source, `${s.id}: falta cabecera`);
  }
  const himno = LIBRARY.find((s) => s.id === 'himno-alegria');
  assert.equal(playable(himno).length, 62);
  assert.equal(playable(LIBRARY.find((s) => s.id === 'twinkle')).length, 42);
});

test('cabeceras didácticas, ligaduras y marcas de violín', () => {
  const s = parseScore(`
    título: Estudio prueba
    sección: escala-sol
    nivel: 3
    enfoque: Velocidad
    rango_tempo: 70-120
    arco: Legato
    objetivo: Practicar ligaduras y 4º dedo.
    consejo: Mantén la mano relajada.
    consejo: Usa poco arco.
    tonalidad: Sol mayor
    compás: 4/4
    tempo: 80
    (Sol3:0.5[dn,mf] La3:0.5) Re4[up,f4,sG] Fa#4[.] Sol4[>] |
  `);
  assert.equal(s.section, 'escala-sol');
  assert.equal(s.level, 3);
  assert.equal(s.focus, 'Velocidad');
  assert.deepEqual(s.tempoRange, [70, 120]);
  assert.equal(s.tips.length, 2);
  assert.equal(s.notes[0].slurStart, true);
  assert.equal(s.notes[0].bow, 'down');
  assert.equal(s.notes[0].dynamic, 'mf');
  assert.equal(s.notes[1].slurEnd, true);
  assert.equal(s.notes[2].finger, 4);
  assert.equal(s.notes[2].string, 'G');
  assert.equal(s.notes[3].articulation, 'staccato');
  assert.equal(s.notes[3].step, 'F');
  assert.equal(s.notes[3].accidental, '#');
  assert.equal(s.notes[4].articulation, 'accent');
});
