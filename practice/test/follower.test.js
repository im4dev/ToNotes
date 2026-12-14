import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScore } from '../score.js';
import { createFollower } from '../follower.js';
import { parseNote } from '../notation.js';

// 4/4 a 60 bpm: 1 s por pulso, cada compás dura 4 s.
const SCORE = parseScore(`
compás: 4/4
tempo: 60
Do4 Re4 Mi4 Fa4 | Sol4 La4 Si4 Do5 | Do5 Si4 La4 Sol4 | Fa4 Mi4 Re4 Do4 |
`);

/** Toca una lista de notas ("Do4", o ["Do4", duración]) seguidas, y junta todos los eventos. */
function play(f, notes, { start = 0, gap = 0.05 } = {}) {
  const out = [];
  let t = start;
  for (const n of notes) {
    const [name, dur = 0.4] = Array.isArray(n) ? n : [n];
    const midi = parseNote(name);
    out.push(...f.noteOn({ midi, time: t }));
    for (let k = t + 0.01; k < t + dur; k += 0.01) out.push(...f.tick(k)); // el reloj avanza
    out.push(...f.noteOff({ midi, time: t + dur, duration: dur }));
    t += dur + gap;
  }
  return { out, time: t };
}

const ALL = ['Do4', 'Re4', 'Mi4', 'Fa4', 'Sol4', 'La4', 'Si4', 'Do5', 'Do5', 'Si4', 'La4', 'Sol4', 'Fa4', 'Mi4', 'Re4', 'Do4'];
const types = (out) => out.map((e) => e.type);

test('corrida perfecta: todo acierto y resumen al final', () => {
  const f = createFollower(SCORE);
  const { out } = play(f, ALL);
  assert.equal(out.filter((e) => e.type === 'acierto').length, 16);
  const fin = out.at(-1);
  assert.equal(fin.type, 'fin');
  assert.equal(fin.summary.firstTry, 16);
  assert.equal(fin.summary.errors, 0);
  assert.equal(fin.summary.accuracy, 1);
  assert.equal(f.state.status, 'terminado');
});

test('antes de empezar se ignora todo lo que no sea la primera nota (afinar)', () => {
  const f = createFollower(SCORE);
  const { out } = play(f, ['La4', 'Mi5', ['La4', 1]]);
  assert.equal(out.length, 0);
  assert.equal(f.state.status, 'listo');
  play(f, ['Do4']);
  assert.equal(f.state.index, 1);
});

test('corrida: nota equivocada sostenida = error; muy corta (<120 ms) se ignora', () => {
  const f = createFollower(SCORE);
  play(f, ['Do4']);
  const corta = play(f, [['Sol#4', 0.08]]);     // roce o salto del detector
  assert.equal(corta.out.length, 0);
  const larga = play(f, [['Sol#4', 0.5]]);      // equivocada de verdad
  assert.deepEqual(larga.out.map((e) => [e.type, e.kind]), [['error', 'equivocada']]);
  assert.equal(larga.out[0].expected, parseNote('Re4'));
  assert.equal(larga.out[0].played, parseNote('Sol#4'));
  // El error se reporta en cuanto la nota dura 120 ms, sin esperar a que termine.
  const f2 = createFollower(SCORE);
  play(f2, ['Do4']);
  f2.noteOn({ midi: parseNote('Sol4'), time: 10 });
  assert.equal(f2.tick(10.1).length, 0);
  assert.equal(f2.tick(10.13)[0].type, 'error');
});

test('corrida: corrige tras equivocarse (error contado una sola vez) y sigue', () => {
  const f = createFollower(SCORE);
  const { out } = play(f, ['Do4', ['Sol#4', 0.5], ['La#4', 0.5], 'Re4', ...ALL.slice(2)]);
  const errores = out.filter((e) => e.type === 'error');
  assert.equal(errores.length, 1);
  const s = out.at(-1).summary;
  assert.deepEqual([s.firstTry, s.wrong, s.extras, s.errors], [15, 1, 1, 1]);
});

test('corrida: sustitución (toca otra nota en lugar de la esperada y sigue)', () => {
  const f = createFollower(SCORE);
  const { out } = play(f, ['Do4', ['Sol4', 0.5], ...ALL.slice(2)]); // Sol4 en lugar de Re4
  const s = out.at(-1).summary;
  assert.deepEqual([s.firstTry, s.wrong, s.skipped, s.errors], [15, 1, 0, 1]);
});

test('un roce breve que coincide con una nota siguiente no la salta', () => {
  const f = createFollower(SCORE);
  const { out } = play(f, ['Do4', ['Fa4', 0.08], 'Re4']); // Fa4 es la nota 4, pero dura 80 ms
  assert.deepEqual(types(out), ['acierto', 'acierto']);
  assert.equal(f.state.index, 2);
});

test('corrida: nota saltada', () => {
  const f = createFollower(SCORE);
  const { out } = play(f, ['Do4', 'Mi4', ...ALL.slice(3)]); // se salta Re4
  const err = out.find((e) => e.type === 'error');
  assert.deepEqual([err.kind, err.index], ['saltada', 1]);
  const s = out.at(-1).summary;
  assert.deepEqual([s.firstTry, s.skipped, s.errors], [15, 1, 1]);
});

test('la misma nota en otra octava cuenta como acierto (desactivable)', () => {
  const f = createFollower(SCORE);
  const { out } = play(f, ['Do4', 'Re6']); // salto a armónico del detector
  assert.deepEqual(types(out), ['acierto', 'acierto']);
  assert.equal(out[1].octava, true);
  const estricto = createFollower(SCORE, { octaveEquivalent: false });
  const r = play(estricto, ['Do4', ['Re6', 0.5]]);
  assert.equal(r.out.at(-1).type, 'error');
});

test('práctica: error → retrocede al inicio del compás ~2 s antes → espera → continúa', () => {
  const f = createFollower(SCORE, { mode: 'practica' });
  // Hasta Do5 (nota 8, compás 2) bien; en Do5 (nota 9, compás 3, t = 8 s) se equivoca.
  const a = play(f, ALL.slice(0, 8));
  const b = play(f, [['Re5', 0.5]], { start: a.time });
  assert.deepEqual(types(b.out), ['error', 'retroceso']);
  const rw = b.out[1];
  // Do5 empieza en t = 8 s; 8 − 2 = 6 s cae en el compás 2 (4–8 s) → vuelve a su inicio (Sol4, nota 4).
  assert.deepEqual([rw.from, rw.to, rw.measure], [8, 4, 2]);
  assert.equal(f.state.status, 'esperando');
  assert.equal(f.state.results[5].status, 'pendiente'); // hay que volver a tocarlas
  // La inercia (seguir tocando justo después) se ignora, aunque coincida con la nota de reinicio.
  const inercia = play(f, [['Sol4', 0.2]], { start: b.time });
  assert.equal(inercia.out.length, 0);
  // Pasado el medio segundo, vuelve a empezar desde Sol4 y esta vez toca bien hasta el final.
  const c = play(f, ALL.slice(4), { start: inercia.time + 0.5 });
  assert.deepEqual(types(c.out).slice(0, 2), ['continuar', 'acierto']);
  assert.equal(c.out.at(-1).type, 'fin');
  const s = c.out.at(-1).summary;
  assert.deepEqual([s.firstTry, s.corrected, s.errors], [15, 1, 1]);
  assert.deepEqual(s.trouble.map((x) => [x.index, x.errors]), [[8, 1]]);
});

test('práctica: mientras espera, las notas que no son la de reinicio se ignoran', () => {
  const f = createFollower(SCORE, { mode: 'practica' });
  const a = play(f, ALL.slice(0, 8));
  const b = play(f, [['Re5', 0.5]], { start: a.time });
  const c = play(f, [['Mi5', 0.5], ['Fa5', 0.5]], { start: b.time + 1 });
  assert.equal(c.out.length, 0);
  assert.equal(f.state.status, 'esperando');
});

test('práctica: error en la primera nota del primer compás vuelve al principio', () => {
  const f = createFollower(SCORE, { mode: 'practica' });
  play(f, ['Do4']);
  const { out } = play(f, [['Fa4', 0.5]], { start: 1 });
  const rw = out.find((e) => e.type === 'retroceso');
  assert.deepEqual([rw.from, rw.to, rw.measure], [1, 0, 1]);
});

test('práctica: saltarse una nota también es error y retrocede', () => {
  const f = createFollower(SCORE, { mode: 'practica' });
  const { out } = play(f, ['Do4', 'Re4', 'Fa4']); // se salta Mi4
  assert.deepEqual(out.slice(2).map((e) => [e.type, e.kind]), [['error', 'saltada'], ['retroceso', undefined]]);
});

test('reset vuelve al estado inicial', () => {
  const f = createFollower(SCORE);
  play(f, ALL.slice(0, 5));
  f.reset();
  assert.deepEqual([f.state.status, f.state.index], ['listo', 0]);
  assert.ok(f.state.results.every((r) => r.status === 'pendiente'));
});

test('notas repetidas: una nota partida no cuenta como error; dos iguales fundidas se dan por tocadas', () => {
  const rep = parseScore('compás: 4/4\ntempo: 60\nDo4 Re4 Re4 Mi4 | Fa4 Fa4 Sol4:2 |');
  // El detector parte el Do4 (suena dos veces) y funde Re4 Re4 y Fa4 Fa4 en una sola nota cada una.
  const f = createFollower(rep);
  const { out } = play(f, ['Do4', 'Do4', ['Re4', 0.8], 'Mi4', ['Fa4', 0.8], 'Sol4']);
  assert.equal(out.filter((e) => e.type === 'error').length, 0);
  assert.equal(out.filter((e) => e.inferida).length, 2);
  assert.equal(out.at(-1).type, 'fin');
  // Pieza que termina en notas repetidas fundidas: termina al acabar la última nota.
  const fin = createFollower(parseScore('Do4 Re4 Re4 Re4'));
  const r = play(fin, ['Do4', ['Re4', 1.2]]);
  assert.equal(r.out.at(-1).type, 'fin');
  assert.equal(r.out.at(-1).summary.errors, 0);
  // Desactivado: se comporta estricto.
  const estricto = createFollower(rep, { lenientRepeats: false });
  const e = play(estricto, ['Do4', ['Do4', 0.5], 'Re4', 'Mi4']);
  assert.ok(e.out.some((x) => x.type === 'error'));
});
