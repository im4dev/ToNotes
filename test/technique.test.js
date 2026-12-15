import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTechniqueModel } from '../src/index.js';
import { tone, TIMBRES, pluck, envelope, midiToFreq } from './synth.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MODEL_DIR = join(__dirname, '..', 'technique', 'models', 'phase1_ast_focal');

let hasOrt = false;
try {
  await import('onnxruntime-node');
  hasOrt = true;
} catch {
  hasOrt = false;
}

const hasModel = existsSync(join(MODEL_DIR, 'model.onnx')) && existsSync(join(MODEL_DIR, 'metadata.json'));

test('loadTechniqueModel falla con error claro si onnxruntime-node no está disponible y no se pasa { ort }', async () => {
  await assert.rejects(
    () => loadTechniqueModel('/nonexistent/model/dir'),
    /ENOENT|onnxruntime-node/,
  );
});

test('inferencia ONNX real con phase1_ast_focal (sierra sostenida vs cuerda pulsada)', { skip: !hasModel || !hasOrt }, async () => {
  const model = await loadTechniqueModel(MODEL_DIR);
  try {
    assert.deepEqual(model.metadata.classes, ['detache', 'pizzicato', 'spiccato', 'harmonics']);

    const sr = model.metadata.sample_rate ?? 16000;
    const sustained = envelope(tone(midiToFreq(69), 1.5, sr, TIMBRES.sierra, { vibratoCents: 20, vibratoHz: 5.5 }), sr);
    const plucked = pluck(midiToFreq(69), 1.0, sr, { seed: 42 });

    const resSustained = await model.classifySamples(sustained);
    const resPlucked = await model.classifySamples(plucked);

    for (const res of [resSustained, resPlucked]) {
      for (const cls of model.metadata.classes) {
        const p = res.probabilities[cls];
        assert.equal(typeof p, 'number');
        assert.ok(Number.isFinite(p) && p >= 0 && p <= 1, `probabilidad inválida para ${cls}: ${p}`);
      }
      assert.ok(Array.isArray(res.active));
    }

    // Las distribuciones deben reaccionar distinto ante un tono sostenido vs una cuerda pulsada
    const diff = model.metadata.classes.reduce(
      (acc, cls) => acc + Math.abs(resSustained.probabilities[cls] - resPlucked.probabilities[cls]),
      0,
    );
    assert.ok(diff > 0.05, `las probabilidades no distinguieron sostenido vs pulsado (diff=${diff.toFixed(4)})`);
  } finally {
    await model.close();
  }
});
