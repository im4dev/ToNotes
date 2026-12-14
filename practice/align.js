// Alineación de una secuencia tocada contra la esperada (sin tiempos, solo el orden).
// Sirve para evaluar offline una pasada completa; el seguimiento en vivo lo hace follower.js.

/**
 * Alineación global (Needleman-Wunsch) esperado ↔ tocado, por número MIDI.
 * Devuelve pasos: { kind: 'ok' | 'octava' | 'error' | 'falta' | 'sobra', expected?, got? }.
 */
export function alignToScore(expected, got) {
  const n = expected.length, k = got.length;
  const score = (a, b) => (a === b ? 2 : (a - b) % 12 === 0 ? 1 : -1);
  const S = Array.from({ length: n + 1 }, (_, i) => Float64Array.from({ length: k + 1 }, (_, j) => -(i + j)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= k; j++) {
    S[i][j] = Math.max(S[i - 1][j - 1] + score(expected[i - 1], got[j - 1]), S[i - 1][j] - 1, S[i][j - 1] - 1);
  }
  const steps = [];
  let i = n, j = k;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && S[i][j] === S[i - 1][j - 1] + score(expected[i - 1], got[j - 1])) {
      const a = expected[i - 1], b = got[j - 1];
      steps.push({ kind: a === b ? 'ok' : (a - b) % 12 === 0 ? 'octava' : 'error', expected: a, got: b });
      i--; j--;
    } else if (i > 0 && S[i][j] === S[i - 1][j] - 1) {
      steps.push({ kind: 'falta', expected: expected[i - 1] }); i--;
    } else {
      steps.push({ kind: 'sobra', got: got[j - 1] }); j--;
    }
  }
  return steps.reverse();
}

/** Conteo por tipo de paso. */
export function countSteps(steps) {
  const c = { ok: 0, octava: 0, error: 0, falta: 0, sobra: 0 };
  for (const s of steps) c[s.kind]++;
  return c;
}
