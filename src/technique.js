// Clasificador de técnicas de ejecución (AST ONNX).
// Usa importaciones dinámicas para no romper la compatibilidad con el navegador en src/index.js.

import { trimSilence, normalizeLoudness, extractAstFeatures } from './ast-fbank.js';

function sigmoid(x) {
  return 1 / (1 + Math.exp(-x));
}

async function decodeAudioWithFfmpeg(audioPath, sampleRate, denoise) {
  const { spawn } = await import('node:child_process');
  const args = ['-v', 'error', '-i', audioPath];
  if (denoise) {
    args.push('-af', 'highpass=f=120,afftdn=nf=-35:nr=6');
  }
  args.push('-ac', '1', '-ar', String(sampleRate), '-f', 'f32le', '-');

  return new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    const errChunks = [];
    let settled = false;

    ff.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(new Error(`No se pudo ejecutar ffmpeg: ${err.message}`));
    });

    ff.stdout.on('data', (chunk) => chunks.push(chunk));
    ff.stderr.on('data', (chunk) => errChunks.push(chunk));

    ff.on('close', (code) => {
      if (settled) return;
      settled = true;
      if (code !== 0) {
        const msg = Buffer.concat(errChunks).toString('utf8').trim();
        reject(new Error(`ffmpeg terminó con código ${code}${msg ? `: ${msg}` : ''}`));
        return;
      }
      const buf = Buffer.concat(chunks);
      const usable = buf.length - (buf.length % 4);
      const out = new Float32Array(usable / 4);
      new Uint8Array(out.buffer).set(buf.subarray(0, usable));
      resolve(out);
    });
  });
}

/**
 * Carga un modelo ONNX de clasificación de técnicas desde un directorio con `model.onnx` y `metadata.json`.
 * @param {string} modelDir
 * @param {object} [opts]
 * @param {object} [opts.ort] instancia de onnxruntime (opcional)
 * @param {Record<string, number>} [opts.thresholds] umbrales por defecto por clase
 */
export async function loadTechniqueModel(modelDir, { ort, thresholds: defaultThresholds } = {}) {
  const { readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');

  const metadata = JSON.parse(await readFile(join(modelDir, 'metadata.json'), 'utf8'));

  let ortModule = ort;
  if (!ortModule) {
    try {
      ortModule = await import('onnxruntime-node');
    } catch (err) {
      throw new Error(
        `No se pudo cargar onnxruntime-node (instálalo como dependencia opcional o pasa { ort }): ${err.message}`,
      );
    }
  }

  const session = await ortModule.InferenceSession.create(join(modelDir, 'model.onnx'));
  const inputName = session.inputNames?.[0] ?? 'input_features';
  const outputName = session.outputNames?.[0] ?? 'logits';

  async function classifySamples(samples16k, { thresholds } = {}) {
    const sr = metadata.sample_rate ?? 16000;
    const winSamples = Math.round((metadata.window_seconds ?? 4.0) * sr);
    const trimmed = trimSilence(samples16k, sr);
    const normed = normalizeLoudness(trimmed, {
      targetDbfs: metadata.loudness_target_dbfs ?? -20.0,
    });

    const windowed = new Float32Array(winSamples);
    if (normed.length >= winSamples) {
      windowed.set(normed.subarray(0, winSamples));
    } else {
      windowed.set(normed);
    }

    const feats = extractAstFeatures(windowed, { sampleRate: sr });
    const tensor = new ortModule.Tensor('float32', feats, [1, 1024, 128]);
    const out = await session.run({ [inputName]: tensor });

    const logits = out[outputName].data;
    const classes = metadata.classes ?? [];
    const usedThresholds = {
      ...(metadata.thresholds || {}),
      ...(defaultThresholds || {}),
      ...(thresholds || {}),
    };

    const probabilities = {};
    const active = [];
    for (let i = 0; i < classes.length; i++) {
      const technique = classes[i];
      const probability = sigmoid(logits[i]);
      probabilities[technique] = probability;
      const threshold = usedThresholds[technique] ?? 0.5;
      if (probability >= threshold) {
        active.push({ technique, probability, threshold });
      }
    }
    active.sort((a, b) => b.probability - a.probability);

    return { active, probabilities, thresholds: usedThresholds };
  }

  async function classifyFile(audioPath, opts = {}) {
    const sr = metadata.sample_rate ?? 16000;
    const samples = await decodeAudioWithFfmpeg(audioPath, sr, Boolean(metadata.denoise));
    return classifySamples(samples, opts);
  }

  async function close() {
    await session.release?.();
  }

  return { metadata, classifySamples, classifyFile, close };
}
