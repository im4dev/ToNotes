// Detector de frecuencia fundamental basado en YIN (de Cheveigné & Kawahara, 2002).
// La función de diferencia se calcula con FFT (O(N log N)) para que sea viable
// en tiempo real incluso en celulares.

import { fft, ifft, nextPow2 } from './fft.js';

/**
 * @param {object} opts
 * @param {number} opts.sampleRate
 * @param {number} opts.frameSize  muestras por análisis (≥ 2 * sampleRate / minFreq)
 * @param {number} [opts.minFreq=40]
 * @param {number} [opts.maxFreq=4200]
 * @param {number} [opts.threshold=0.15]  umbral absoluto de YIN (más bajo = más estricto)
 */
/** Desplazamiento sub-muestra del mínimo de una parábola por 3 puntos, acotado a ±1. */
function parabolicOffset(s0, s1, s2) {
  const denom = s0 - 2 * s1 + s2;
  if (!(denom > 0)) return 0;
  return Math.max(-1, Math.min(1, (s0 - s2) / (2 * denom)));
}

/** Valor mínimo estimado (interpolado) del valle centrado en t. */
function valleyDepth(arr, t) {
  const s0 = arr[t - 1], s1 = arr[t], s2 = arr[t + 1];
  const denom = s0 - 2 * s1 + s2;
  if (!(denom > 0)) return s1;
  return Math.max(0, s1 - ((s0 - s2) ** 2) / (8 * denom));
}

export function createPitchDetector({ sampleRate, frameSize, minFreq = 40, maxFreq = 4200, threshold = 0.15 }) {
  // Margen de una muestra bajo el período mínimo para no cortar el mínimo de las notas más agudas.
  const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq) - 1);
  const tauMax = Math.ceil(sampleRate / minFreq);
  if (frameSize < 2 * tauMax) {
    throw new Error(`frameSize ${frameSize} demasiado chico para minFreq ${minFreq} Hz (mínimo ${2 * tauMax})`);
  }
  const W = frameSize - tauMax; // ventana de integración
  const M = nextPow2(frameSize);

  const zRe = new Float64Array(M), zIm = new Float64Array(M);
  const pRe = new Float64Array(M), pIm = new Float64Array(M);
  const energy = new Float64Array(tauMax + 1); // e[τ] = Σ x[j]² para j en [τ, τ+W)
  const diff = new Float64Array(tauMax + 1);   // función de diferencia d[τ]
  const cmnd = new Float64Array(tauMax + 1);   // diferencia normalizada acumulada
  const x = new Float64Array(frameSize);

  /**
   * @param {Float32Array|Float64Array} frame  exactamente frameSize muestras
   * @returns {{freq:number, clarity:number} | null}
   *   clarity ∈ [0,1]: 1 = periodicidad perfecta, ~0 = ruido.
   */
  function detect(frame) {
    // Quitar componente DC.
    let mean = 0;
    for (let i = 0; i < frameSize; i++) mean += frame[i];
    mean /= frameSize;
    for (let i = 0; i < frameSize; i++) x[i] = frame[i] - mean;

    // Correlación cruzada c[τ] = Σ_{j<W} x[j]·x[j+τ] vía FFT.
    // No hay aliasing circular porque j+τ ≤ W-1+tauMax = frameSize-1 < M.
    // Truco: las dos FFT reales (a = x[0..W), b = x[0..N)) se hacen con UNA FFT compleja z = a + i·b.
    zRe.fill(0); zIm.fill(0);
    for (let i = 0; i < W; i++) zRe[i] = x[i];
    for (let i = 0; i < frameSize; i++) zIm[i] = x[i];
    fft(zRe, zIm);
    for (let k = 0; k < M; k++) {
      const j = (M - k) & (M - 1);
      // A = (Z[k] + conj(Z[M-k])) / 2 ;  B = (Z[k] - conj(Z[M-k])) / 2i
      const ar = (zRe[k] + zRe[j]) / 2, ai = (zIm[k] - zIm[j]) / 2;
      const br = (zIm[k] + zIm[j]) / 2, bi = (zRe[j] - zRe[k]) / 2;
      // conj(A) · B
      pRe[k] = ar * br + ai * bi;
      pIm[k] = ar * bi - ai * br;
    }
    ifft(pRe, pIm); // pRe[τ] = c[τ]

    // Energías deslizantes.
    let e = 0;
    for (let j = 0; j < W; j++) e += x[j] * x[j];
    energy[0] = e;
    for (let tau = 1; tau <= tauMax; tau++) {
      e += x[tau + W - 1] * x[tau + W - 1] - x[tau - 1] * x[tau - 1];
      energy[tau] = e;
    }
    if (energy[0] <= 1e-12) return null;

    // d[τ] = e[0] + e[τ] - 2c[τ]  →  CMND (paso 3 de YIN).
    cmnd[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      const d = Math.max(0, energy[0] + energy[tau] - 2 * pRe[tau]);
      diff[tau] = d;
      running += d;
      cmnd[tau] = running > 0 ? (d * tau) / running : 1;
    }

    // Umbral absoluto: primer mínimo bajo el umbral (evita errores de octava).
    let best = -1;
    for (let tau = tauMin; tau < tauMax; tau++) {
      if (cmnd[tau] < threshold) {
        while (tau + 1 < tauMax && cmnd[tau + 1] < cmnd[tau]) tau++;
        best = tau;
        break;
      }
    }
    // Si nada pasó el umbral (señal ruidosa), tomamos el PRIMER valle casi tan profundo
    // como el mínimo global; el global puro suele caer en un múltiplo (error de octava).
    if (best < 0) {
      let min = Infinity;
      for (let tau = tauMin; tau < tauMax; tau++) if (cmnd[tau] < min) min = cmnd[tau];
      const relaxed = min + Math.max(0.03, min * 0.2);
      for (let tau = tauMin; tau < tauMax; tau++) {
        if (cmnd[tau] <= relaxed) {
          while (tau + 1 < tauMax && cmnd[tau + 1] < cmnd[tau]) tau++;
          best = tau;
          break;
        }
      }
    }
    if (best < 0) return null;

    // Verificación de sub-octava: en instrumentos con fundamental débil (contrabajo, cello
    // frotados) el valle en τ apenas pasa el umbral pero el de 2τ es mucho más profundo:
    // el período real es 2τ y YIN puro daría una octava arriba.
    // Se compara la profundidad interpolada de cada valle, y solo para períodos ≥ 20 muestras
    // (< ~2.2 kHz): más arriba el fondo real cae entre muestras y la comparación no es fiable,
    // y además ahí no existen instrumentos con fundamental débil.
    while (best >= 20 && 2 * best + 2 < tauMax) {
      let t2 = 2 * best;
      for (let t = 2 * best - 2; t <= 2 * best + 2; t++) if (cmnd[t] < cmnd[t2]) t2 = t;
      const d1 = valleyDepth(cmnd, best), d2 = valleyDepth(cmnd, t2);
      if (d2 < d1 * 0.5 && d1 - d2 > 0.05) best = t2;
      else break;
    }
    let bestCmnd = cmnd[best];

    // Interpolación parabólica sobre d[τ] (no sobre la CMND, que está sesgada en períodos cortos).
    let period = best;
    if (best > 1 && best < tauMax) period = best + parabolicOffset(diff[best - 1], diff[best], diff[best + 1]);

    // Refinamiento: medir k períodos completos y dividir entre k reduce el error de
    // interpolación ~k veces (clave en notas agudas, donde un período son pocas muestras).
    // Se hace escalonado (k = 2, 4, 8, ...) para que cada paso corrija al anterior y la
    // predicción k·período nunca se aleje del mínimo real.
    // Solo tiene sentido si hay periodicidad real (claridad > 0.5).
    const limit = Math.max(threshold, cmnd[best] * 2);
    for (let k = 2; cmnd[best] < 0.5 && k * period < tauMax - 2; k *= 2) {
      const center = Math.round(k * period);
      let tk = center;
      for (let t = Math.max(2, center - 2); t <= Math.min(tauMax - 1, center + 2); t++) {
        if (diff[t] < diff[tk]) tk = t;
      }
      if (cmnd[tk] >= limit) break; // ya no es periódica a esa distancia (vibrato, ataque…)
      const refined = (tk + parabolicOffset(diff[tk - 1], diff[tk], diff[tk + 1])) / k;
      if (Math.abs(refined - period) > 0.5 / k + 0.05) break;
      period = refined;
      bestCmnd = Math.min(bestCmnd, cmnd[tk]);
    }

    if (!(period >= tauMin && period <= tauMax)) return null; // defensa ante casos degenerados

    return {
      freq: sampleRate / period,
      clarity: Math.min(1, Math.max(0, 1 - bestCmnd)),
    };
  }

  return { detect, frameSize, tauMin, tauMax };
}
