// Cálculo de métricas expresivas por nota a partir de las series de tiempo
// recolectadas por el tracker (pitch, nivel en dB, claridad y tiempos).

const round1 = (x) => Math.round(x * 10) / 10;
const round3 = (x) => Math.round(x * 1000) / 1000;

/**
 * Estima la presencia, frecuencia (Hz) y profundidad (±cents) del vibrato
 * mediante cruces por cero de la serie de cents sin tendencia lenta.
 */
function detectVibrato(times, centsSeries) {
  const n = centsSeries.length;
  const none = { present: false, rateHz: 0, depthCents: 0 };
  if (n < 15) return none;
  const duration = times[n - 1] - times[0];
  if (duration < 0.25) return none;

  const dt = duration / (n - 1);
  // Ventana de media móvil de ~0.24 s para quitar deriva lenta sin atenuar 4-9 Hz.
  const halfWin = Math.max(2, Math.round(0.12 / dt));
  const detrended = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const lo = Math.max(0, i - halfWin);
    const hi = Math.min(n - 1, i + halfWin);
    let sum = 0;
    for (let j = lo; j <= hi; j++) sum += centsSeries[j];
    detrended[i] = centsSeries[i] - sum / (hi - lo + 1);
  }

  let sumSq = 0;
  for (let i = 0; i < n; i++) sumSq += detrended[i] * detrended[i];
  const depthCents = Math.sqrt(sumSq / n) * Math.SQRT2;
  if (depthCents < 10) return none;

  // Cruces ascendentes por cero con histéresis de ±3 cents para ignorar ruido mínimo.
  const dead = 3;
  const crossings = [];
  let state = detrended[0] >= dead ? 1 : detrended[0] <= -dead ? -1 : 0;
  for (let i = 1; i < n; i++) {
    const v = detrended[i];
    if (state <= 0 && v >= dead) {
      const prev = detrended[i - 1];
      const frac = v !== prev ? -prev / (v - prev) : 0;
      const tCross = times[i - 1] + Math.max(0, Math.min(1, frac)) * (times[i] - times[i - 1]);
      if (state === -1) crossings.push(tCross);
      state = 1;
    } else if (v <= -dead) {
      state = -1;
    }
  }

  if (crossings.length < 3) return none;
  let periodSum = 0;
  for (let i = 1; i < crossings.length; i++) periodSum += crossings[i] - crossings[i - 1];
  const avgPeriod = periodSum / (crossings.length - 1);
  const rateHz = avgPeriod > 0 ? 1 / avgPeriod : 0;
  if (rateHz < 3 || rateHz > 10) return none;

  return {
    present: true,
    rateHz: round1(rateHz),
    depthCents: round1(depthCents),
  };
}

/**
 * Calcula métricas expresivas de una nota cerrada.
 * @param {object} data
 * @param {number} data.medianMidi
 * @param {number[]} data.times
 * @param {number[]} data.pitches
 * @param {number[]} data.dbs
 * @param {number[]} data.clarities
 * @param {number} data.peakDb
 * @param {'attack'|'reattack'|'legato'} data.articulation
 * @param {number|null} data.gapBeforeMs
 * @param {number|null} data.ioi
 */
export function computeNoteMetrics({
  medianMidi,
  times,
  pitches,
  dbs,
  clarities,
  peakDb,
  articulation,
  gapBeforeMs,
  ioi,
}) {
  const n = pitches.length;

  // Estabilidad y claridad
  const centsSeries = new Array(n);
  let sumSqCents = 0;
  let sumClarity = 0;
  for (let i = 0; i < n; i++) {
    const c = (pitches[i] - medianMidi) * 100;
    centsSeries[i] = c;
    sumSqCents += c * c;
    sumClarity += clarities[i];
  }
  const sortedCents = [...centsSeries].sort((a, b) => a - b);
  const p10 = sortedCents[Math.floor((n - 1) * 0.1)];
  const p90 = sortedCents[Math.floor((n - 1) * 0.9)];

  // Volumen / dinámica
  let sumDb = 0;
  for (let i = 0; i < n; i++) sumDb += dbs[i];
  const avgDb = sumDb / n;
  const endDb = dbs[n - 1];

  // Suavidad de ataque: primer pico local dentro de 1.5 dB del pico global.
  let attackIdx = n - 1;
  for (let i = 0; i < n; i++) {
    if (dbs[i] >= peakDb - 1.5 && (i === n - 1 || dbs[i + 1] <= dbs[i])) {
      attackIdx = i;
      break;
    }
  }
  const attackSec = Math.max(0, times[attackIdx] - times[0]);
  const attackMs = Math.round(attackSec * 1000);
  const attackSlopeDbPerSec = attackSec > 0 ? round1((dbs[attackIdx] - dbs[0]) / attackSec) : 0;

  return {
    peakDb: round1(peakDb),
    avgDb: round1(avgDb),
    dynamicRangeDb: round1(Math.max(0, peakDb - endDb)),
    stabilityCents: round1(Math.sqrt(sumSqCents / n)),
    pitchRangeCents: round1(p90 - p10),
    avgClarity: round3(sumClarity / n),
    articulation,
    attackMs,
    attackSlopeDbPerSec,
    gapBeforeMs: gapBeforeMs === null ? null : Math.round(gapBeforeMs),
    ioi: ioi === null ? null : round3(ioi),
    vibrato: detectVibrato(times, centsSeries),
  };
}
