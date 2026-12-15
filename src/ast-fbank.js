import { fft } from './fft.js';

const KALDI_LOG_FLOOR = 1.192092955078125e-7;

const hanningCache = new Map();
const melFilterbankCache = new Map();

function melScale(freqHz) {
  return 1127 * Math.log(1 + freqHz / 700);
}

function getHanningWindow(frameLength) {
  let win = hanningCache.get(frameLength);
  if (win) return win;

  win = new Float64Array(frameLength);
  if (frameLength === 1) {
    win[0] = 1;
  } else {
    const denom = frameLength - 1;
    for (let i = 0; i < frameLength; i++) {
      win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / denom);
    }
  }
  hanningCache.set(frameLength, win);
  return win;
}

function getMelFilterbank(sampleRate, fftLength, numMelBins, minFreq, maxFreq) {
  const key = `${sampleRate}:${fftLength}:${numMelBins}:${minFreq}:${maxFreq}`;
  let bank = melFilterbankCache.get(key);
  if (bank) return bank;

  const fftBins = (fftLength >> 1) + 1;
  const hiFreq = maxFreq > 0 ? maxFreq : sampleRate / 2 + maxFreq;
  const melLow = melScale(minFreq);
  const melHigh = melScale(hiFreq);
  const melDelta = (melHigh - melLow) / (numMelBins + 1);
  const binFreqStep = sampleRate / fftLength;

  const binMels = new Float64Array(fftBins);
  for (let k = 0; k < fftBins; k++) {
    binMels[k] = melScale(k * binFreqStep);
  }

  bank = new Array(numMelBins);
  for (let m = 0; m < numMelBins; m++) {
    const leftMel = melLow + m * melDelta;
    const centerMel = melLow + (m + 1) * melDelta;
    const rightMel = melLow + (m + 2) * melDelta;
    const upDenom = centerMel - leftMel;
    const downDenom = rightMel - centerMel;

    let startBin = -1;
    let endBin = -1;
    const tmp = [];

    for (let k = 0; k < fftBins; k++) {
      const mFreq = binMels[k];
      const upSlope = (mFreq - leftMel) / upDenom;
      const downSlope = (rightMel - mFreq) / downDenom;
      const w = Math.min(upSlope, downSlope);
      if (w > 0) {
        if (startBin === -1) startBin = k;
        endBin = k;
        tmp.push(w);
      }
    }

    if (startBin === -1) {
      bank[m] = { startBin: 0, weights: new Float64Array(0) };
    } else {
      bank[m] = { startBin, endBin, weights: Float64Array.from(tmp) };
    }
  }

  melFilterbankCache.set(key, bank);
  return bank;
}

/**
 * Trim leading and trailing silence below thresholdDb while preserving marginS
 * around the first and last active frames.
 */
export function trimSilence(
  samples,
  sampleRate = 16000,
  { thresholdDb = -45, marginS = 0.05, frameMs = 20 } = {},
) {
  if (!samples || samples.length === 0) {
    return new Float32Array(0);
  }

  const frameLen = Math.max(1, Math.floor((sampleRate * frameMs) / 1000));
  const numFrames = Math.floor(samples.length / frameLen);
  if (numFrames === 0) {
    return new Float32Array(samples);
  }

  const threshAmp = 10 ** (thresholdDb / 20);
  const threshSq = threshAmp * threshAmp;

  let firstActive = -1;
  let lastActive = -1;

  for (let fi = 0; fi < numFrames; fi++) {
    const lo = fi * frameLen;
    const hi = lo + frameLen;
    let sumSq = 0;
    for (let i = lo; i < hi; i++) {
      const s = samples[i];
      sumSq += s * s;
    }
    if (sumSq / frameLen >= threshSq) {
      if (firstActive === -1) firstActive = lo;
      lastActive = hi;
    }
  }

  if (firstActive === -1) {
    return new Float32Array(samples);
  }

  const margin = Math.floor(sampleRate * marginS);
  const start = Math.max(0, firstActive - margin);
  const end = Math.min(samples.length, lastActive + margin);
  const out = new Float32Array(end - start);
  for (let i = 0; i < out.length; i++) {
    out[i] = samples[start + i];
  }
  return out;
}

/**
 * Peak-limited RMS loudness normalization preserving relative dynamics.
 */
export function normalizeLoudness(
  samples,
  { targetDbfs = -20, maxGainDb = 12, peakCeilingDbfs = -1 } = {},
) {
  if (!samples || samples.length === 0) {
    return new Float32Array(0);
  }

  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    sumSq += s * s;
    const abs = s < 0 ? -s : s;
    if (abs > peak) peak = abs;
  }

  const meanSq = sumSq / samples.length;
  if (meanSq <= 0) {
    return new Float32Array(samples);
  }

  const rms = Math.sqrt(meanSq);
  const curDbfs = 20 * Math.log10(Math.max(rms, 1e-9));
  const gainDb = Math.max(-maxGainDb, Math.min(maxGainDb, targetDbfs - curDbfs));
  let gain = 10 ** (gainDb / 20);

  const ceiling = 10 ** (peakCeilingDbfs / 20);
  if (peak > 0 && peak * gain > ceiling) {
    gain = ceiling / peak;
  }

  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] * gain;
    out[i] = v < -1 ? -1 : v > 1 ? 1 : v;
  }
  return out;
}

/**
 * Extract Kaldi-compatible 128-bin log-mel filterbank features normalized for AST.
 * Returns Float32Array(maxLength * numMelBins) in row-major [frame, melBin] order.
 */
export function extractAstFeatures(samples, opts = {}) {
  const {
    sampleRate = 16000,
    numMelBins = 128,
    maxLength = 1024,
    frameLength = 400,
    hopLength = 160,
    fftLength = 512,
    preemphasis = 0.97,
    minFreq = 20,
    maxFreq = 8000,
    mean = -4.2677393,
    std = 4.5689974,
  } = opts;

  if ((fftLength & (fftLength - 1)) !== 0 || fftLength < frameLength) {
    throw new RangeError(`fftLength (${fftLength}) must be a power of 2 >= frameLength (${frameLength})`);
  }

  const totalSize = maxLength * numMelBins;
  const features = new Float32Array(totalSize);
  const n = samples ? samples.length : 0;

  const numFrames = n >= frameLength
    ? Math.min(maxLength, 1 + Math.floor((n - frameLength) / hopLength))
    : 0;

  if (numFrames > 0) {
    let globalSum = 0;
    for (let i = 0; i < n; i++) globalSum += samples[i];
    const globalMean = globalSum / n;

    const work = new Float32Array(n);
    for (let i = 0; i < n; i++) work[i] = samples[i] - globalMean;

    const win = getHanningWindow(frameLength);
    const melBank = getMelFilterbank(sampleRate, fftLength, numMelBins, minFreq, maxFreq);
    const fftBins = (fftLength >> 1) + 1;
    const re = new Float64Array(fftLength);
    const im = new Float64Array(fftLength);
    const pow = new Float64Array(fftBins);

    for (let t = 0; t < numFrames; t++) {
      const start = t * hopLength;

      let frameSum = 0;
      for (let i = 0; i < frameLength; i++) {
        frameSum += work[start + i];
      }
      const frameMean = frameSum / frameLength;

      let prev = work[start] - frameMean;
      re[0] = prev * (1 - preemphasis) * win[0];
      for (let i = 1; i < frameLength; i++) {
        const cur = work[start + i] - frameMean;
        re[i] = (cur - preemphasis * prev) * win[i];
        prev = cur;
      }
      re.fill(0, frameLength);
      im.fill(0);

      fft(re, im);

      for (let k = 0; k < fftBins; k++) {
        const r = re[k];
        const imk = im[k];
        pow[k] = r * r + imk * imk;
      }

      const rowOffset = t * numMelBins;
      for (let m = 0; m < numMelBins; m++) {
        const { startBin, weights } = melBank[m];
        let melEnergy = 0;
        for (let j = 0; j < weights.length; j++) {
          melEnergy += pow[startBin + j] * weights[j];
        }
        features[rowOffset + m] = Math.log(Math.max(melEnergy, KALDI_LOG_FLOOR));
      }
    }
  }

  const scale = std * 2.0;
  for (let i = 0; i < totalSize; i++) {
    features[i] = (features[i] - mean) / scale;
  }

  return features;
}
