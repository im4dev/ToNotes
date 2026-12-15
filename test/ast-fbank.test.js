import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trimSilence, normalizeLoudness, extractAstFeatures } from '../src/ast-fbank.js';

function makeSine(freqHz, durationS, amplitude = 0.25, sampleRate = 16000) {
  const n = Math.floor(durationS * sampleRate);
  const out = new Float32Array(n);
  const w = (2 * Math.PI * freqHz) / sampleRate;
  for (let i = 0; i < n; i++) {
    out[i] = amplitude * Math.sin(w * i);
  }
  return out;
}

function rms(samples) {
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i];
  }
  return Math.sqrt(sumSq / samples.length);
}

test('trimSilence removes leading and trailing silence while keeping margins', () => {
  const sr = 16000;
  const leadSamples = sr * 1; // 1.0s silence
  const activeSamples = sr * 0.5; // 0.5s 440 Hz tone
  const trailSamples = sr * 1; // 1.0s silence
  const total = leadSamples + activeSamples + trailSamples;
  const audio = new Float32Array(total);
  const tone = makeSine(440, 0.5, 0.2, sr);
  audio.set(tone, leadSamples);

  const trimmed = trimSilence(audio, sr, { thresholdDb: -45, marginS: 0.05, frameMs: 20 });
  assert.ok(trimmed instanceof Float32Array);

  const margin = Math.floor(sr * 0.05); // 800 samples
  const expectedLen = activeSamples + 2 * margin;
  assert.equal(trimmed.length, expectedLen);

  // Leading and trailing margins should still be zero, and the active tone preserved in the middle.
  assert.equal(trimmed[0], 0);
  assert.equal(trimmed[trimmed.length - 1], 0);
  const middleRms = rms(trimmed.subarray(margin, margin + activeSamples));
  assert.ok(middleRms > 0.1);
});

test('trimSilence returns Float32Array copy when all frames are silent', () => {
  const silent = new Float32Array(1600);
  const res = trimSilence(silent, 16000);
  assert.ok(res instanceof Float32Array);
  assert.notEqual(res, silent);
  assert.equal(res.length, silent.length);
});

test('normalizeLoudness scales quiet signals toward -20 dBFS within maxGainDb and peak ceiling', () => {
  // Sine wave with amplitude 0.056234 -> RMS ~ 0.03976 -> ~ -28.01 dBFS (needs ~+8 dB, within +12 dB cap)
  const quiet = makeSine(440, 0.5, 0.056234, 16000);
  const normed = normalizeLoudness(quiet, { targetDbfs: -20, maxGainDb: 12, peakCeilingDbfs: -1 });
  assert.ok(normed instanceof Float32Array);
  const outDbfs = 20 * Math.log10(rms(normed));
  assert.ok(Math.abs(outDbfs - (-20)) < 0.1, `expected ~ -20 dBFS, got ${outDbfs}`);

  // Very quiet signal (-50 dBFS): gain is capped at +12 dB -> ~ -38 dBFS
  const veryQuiet = makeSine(440, 0.5, 0.00447, 16000);
  const cappedGain = normalizeLoudness(veryQuiet, { targetDbfs: -20, maxGainDb: 12, peakCeilingDbfs: -1 });
  const inDbfs = 20 * Math.log10(rms(veryQuiet));
  const cappedOutDbfs = 20 * Math.log10(rms(cappedGain));
  assert.ok(Math.abs((cappedOutDbfs - inDbfs) - 12) < 0.05, `expected +12 dB gain, got ${cappedOutDbfs - inDbfs}`);

  // Spiky signal: low RMS but high peak -> capped by peakCeilingDbfs = -1 dBFS
  const spiky = new Float32Array(1600);
  spiky[100] = 0.7;
  const cappedPeak = normalizeLoudness(spiky, { targetDbfs: -20, maxGainDb: 12, peakCeilingDbfs: -1 });
  const expectedCeiling = 10 ** (-1 / 20);
  let maxAbs = 0;
  for (let i = 0; i < cappedPeak.length; i++) {
    const a = Math.abs(cappedPeak[i]);
    if (a > maxAbs) maxAbs = a;
  }
  assert.ok(maxAbs <= expectedCeiling + 1e-6, `peak ${maxAbs} exceeded ceiling ${expectedCeiling}`);
});

test('extractAstFeatures returns 131072 finite values with exact right-padding and tone vs silence contrast', () => {
  const sr = 16000;
  const durationS = 1.0; // 16000 samples -> 98 frames (1 + floor((16000 - 400) / 160))
  const tone = makeSine(440, durationS, 0.2, sr);
  const silence = new Float32Array(sr * durationS);

  const toneFeat = extractAstFeatures(tone);
  const silenceFeat = extractAstFeatures(silence);

  assert.ok(toneFeat instanceof Float32Array);
  assert.equal(toneFeat.length, 1024 * 128);
  assert.equal(silenceFeat.length, 1024 * 128);

  for (let i = 0; i < toneFeat.length; i++) {
    assert.ok(Number.isFinite(toneFeat[i]), `non-finite value at ${i}`);
  }

  const numFrames = 1 + Math.floor((tone.length - 400) / 160);
  assert.equal(numFrames, 98);
  const expectedPad = Math.fround((0 - (-4.2677393)) / (4.5689974 * 2));

  // Verify right-padded frames match expected normalized 0.0 exactly
  for (let t = numFrames; t < 1024; t++) {
    const offset = t * 128;
    for (let m = 0; m < 128; m++) {
      assert.equal(toneFeat[offset + m], expectedPad);
      assert.equal(silenceFeat[offset + m], expectedPad);
    }
  }

  // Compare active frames (0..numFrames-1) energy and variance between 440 Hz tone and silence
  const activeCount = numFrames * 128;
  let toneMean = 0;
  let silenceMean = 0;
  for (let i = 0; i < activeCount; i++) {
    toneMean += toneFeat[i];
    silenceMean += silenceFeat[i];
  }
  toneMean /= activeCount;
  silenceMean /= activeCount;

  let toneVar = 0;
  let silenceVar = 0;
  for (let i = 0; i < activeCount; i++) {
    const dt = toneFeat[i] - toneMean;
    const ds = silenceFeat[i] - silenceMean;
    toneVar += dt * dt;
    silenceVar += ds * ds;
  }
  toneVar /= activeCount;
  silenceVar /= activeCount;

  assert.ok(toneMean > silenceMean + 0.1, `expected tone mean (${toneMean}) > silence mean (${silenceMean}) + 0.1`);
  assert.ok(toneVar > silenceVar + 0.1, `expected tone variance (${toneVar}) >> silence variance (${silenceVar})`);

  // Verify peak mel bin for 440 Hz in a middle active frame (~frame 50) is near mel bin 22-24
  const frameOffset = 50 * 128;
  let peakBin = 0;
  let peakVal = -Infinity;
  for (let m = 0; m < 128; m++) {
    if (toneFeat[frameOffset + m] > peakVal) {
      peakVal = toneFeat[frameOffset + m];
      peakBin = m;
    }
  }
  assert.ok(peakBin >= 20 && peakBin <= 26, `expected 440 Hz peak mel bin around 22-23, got ${peakBin}`);
  assert.ok(peakVal > silenceFeat[frameOffset + peakBin] + 1.0, `expected 440 Hz peak (${peakVal}) >> silence (${silenceFeat[frameOffset + peakBin]})`);
});
