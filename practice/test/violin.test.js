import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getKeySignature,
  staffPosition,
  resolveMeasureAccidentals,
  getViolinFingering,
  G_MAJOR_FINGERBOARD,
} from '../violin.js';
import { parseScore } from '../score.js';
import { G_MAJOR_LIBRARY, LIBRARY, LEVELS } from '../library.js';

test('armaduras de tonalidades habituales en violín', () => {
  const sol = getKeySignature('Sol mayor');
  assert.equal(sol.sharps, 1);
  assert.equal(sol.accidentals.F, '#');
  assert.deepEqual(sol.glyphs.map((g) => [g.step, g.pos]), [['F', 8]]);

  const la = getKeySignature('La mayor');
  assert.equal(la.sharps, 3);
  assert.deepEqual(la.glyphs.map((g) => g.step), ['F', 'C', 'G']);

  const solm = getKeySignature('Sol menor');
  assert.equal(solm.flats, 2);
  assert.equal(solm.preferFlats, true);
  assert.deepEqual(solm.glyphs.map((g) => g.step), ['B', 'E']);
});

test('posiciones en pentagrama en clave de Sol', () => {
  assert.equal(staffPosition('E', 4), 0);   // 1ª línea
  assert.equal(staffPosition('G', 4), 2);   // 2ª línea (clave de Sol)
  assert.equal(staffPosition('B', 4), 4);   // 3ª línea (central)
  assert.equal(staffPosition('F', 5), 8);   // 5ª línea (superior)
  assert.equal(staffPosition('G', 3), -5);  // bajo 2ª línea adicional
  assert.equal(staffPosition('B', 5), 11);  // sobre 1ª línea adicional superior
});

test('alteraciones accidentales por compás respetan la armadura', () => {
  const score = parseScore(`
    tonalidad: Sol mayor
    compás: 4/4
    Fa#4 Fa4 Fa4 Fa#4 | Fa#4 Sib4 Si4 Sol4 |
  `);
  const keySig = getKeySignature(score.key);
  const m1 = resolveMeasureAccidentals(score.notes.slice(0, 4), keySig);
  // Fa#4 está en armadura -> '', Fa4 necesita becuadro -> 'n', siguiente Fa4 sigue natural -> '', Fa#4 vuelve a sostenido -> '#'
  assert.deepEqual(m1, ['', 'n', '', '#']);

  const m2 = resolveMeasureAccidentals(score.notes.slice(4, 8), keySig);
  // Compás nuevo: Fa#4 no lleva alteración, Sib4 lleva 'b', Si4 lleva 'n', Sol4 ''
  assert.deepEqual(m2, ['', 'b', 'n', '']);
});

test('digitación de violín en 1ª posición para Sol mayor (cambio de 2º dedo)', () => {
  // Cuerdas Sol y Re: 2º dedo ALTO (Si3, Fa#4)
  assert.deepEqual([getViolinFingering(55).string, getViolinFingering(55).label], ['G', '0']);
  assert.deepEqual([getViolinFingering(59).string, getViolinFingering(59).label], ['G', '2↑']);
  assert.deepEqual([getViolinFingering(66).string, getViolinFingering(66).label], ['D', '2↑']);
  // Cuerdas La y Mi: 2º dedo BAJO (Do5, Sol5)
  assert.deepEqual([getViolinFingering(72).string, getViolinFingering(72).label], ['A', '2↓']);
  assert.deepEqual([getViolinFingering(79).string, getViolinFingering(79).label], ['E', '2↓']);
  // 4º dedo forzado en cuerda Sol (Re4 = 62)
  const f4 = getViolinFingering(62, { string: 'G', finger: 4 });
  assert.equal(f4.string, 'G');
  assert.equal(f4.finger, 4);
  assert.equal(f4.label, '4');
});

test('biblioteca Escala de Sol cubre los 4 niveles (24 estudios) y repertorio ampliado', () => {
  assert.equal(G_MAJOR_LIBRARY.length, 24);
  assert.equal(LIBRARY.length, 32);
  for (const lv of Object.keys(LEVELS).map(Number)) {
    const count = G_MAJOR_LIBRARY.filter((s) => s.level === lv).length;
    assert.equal(count, 6, `Nivel ${lv} debería tener 6 estudios`);
  }
  const focuses = new Set(G_MAJOR_LIBRARY.map((s) => s.focus));
  for (const expectedFocus of ['Velocidad', 'Tonalidad', 'Afinación', 'Ritmo y arco', 'Digitación', 'Intervalos', 'Cruces de cuerda']) {
    assert.ok(focuses.has(expectedFocus), `falta enfoque "${expectedFocus}"`);
  }
  for (const s of G_MAJOR_LIBRARY) {
    assert.ok(s.goal.length > 10, `${s.id}: falta objetivo didáctico`);
    assert.ok(s.tips.length >= 1, `${s.id}: faltan consejos`);
    assert.ok(Array.isArray(s.tempoRange) && s.tempoRange[1] > s.tempoRange[0], `${s.id}: rango_tempo inválido`);
  }
  assert.equal(G_MAJOR_FINGERBOARD.length, 4);
});
