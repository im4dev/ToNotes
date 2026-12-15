#!/usr/bin/env node
// Detecta las notas de un archivo de audio (cualquier formato que lea ffmpeg).
// Uso: npx tonotes archivo.mp3 [--instrumento guitarra] [--a4 442] [--bemoles] [--json]

import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import { createNoteEngine, INSTRUMENT_PRESETS, loadTechniqueModel } from '../src/index.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    instrumento: { type: 'string', short: 'i', default: 'general' },
    min: { type: 'string' },
    max: { type: 'string' },
    a4: { type: 'string', default: '440' },
    bemoles: { type: 'boolean', default: false },
    silencio: { type: 'string', default: '-70' },
    tecnicas: { type: 'string' },
    json: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h' },
  },
});

if (values.help || positionals.length !== 1) {
  console.log(`Uso: tonotes <archivo> [opciones]

  -i, --instrumento <n>  ${Object.keys(INSTRUMENT_PRESETS).join(' | ')} (default: general)
      --min <Hz>         frecuencia mínima (sobrescribe el preset)
      --max <Hz>         frecuencia máxima
      --a4 <Hz>          afinación de referencia (default: 440)
      --bemoles          mostrar bemoles en vez de sostenidos
      --silencio <dB>    nivel bajo el cual se ignora el audio (default: -70)
      --tecnicas <dir>   clasificar técnicas con el modelo ONNX en <dir>
      --json             salida JSON (una nota por línea)`);
  process.exit(values.help ? 0 : 1);
}

const preset = INSTRUMENT_PRESETS[values.instrumento];
if (!preset) {
  console.error(`Instrumento desconocido: ${values.instrumento}`);
  process.exit(1);
}

const SR = 44100;
const engine = createNoteEngine({
  sampleRate: SR,
  minFreq: Number(values.min ?? preset.minFreq),
  maxFreq: Number(values.max ?? preset.maxFreq),
  a4: Number(values.a4),
  flats: values.bemoles,
  silenceDb: Number(values.silencio),
});

const ff = spawn('ffmpeg', ['-v', 'error', '-i', positionals[0], '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
ff.on('error', () => {
  console.error('No se pudo ejecutar ffmpeg. Instálalo para leer archivos de audio.');
  process.exit(1);
});

const techniqueTask = values.tecnicas
  ? (async () => {
      const model = await loadTechniqueModel(values.tecnicas);
      try {
        return await model.classifyFile(positionals[0]);
      } finally {
        await model.close();
      }
    })().then(
      (res) => ({ res, err: null }),
      (err) => ({ res: null, err }),
    )
  : null;

const fmt = (t) => t.toFixed(2).padStart(7);
let count = 0;
function print(events) {
  for (const ev of events) {
    if (ev.type !== 'noteoff') continue;
    count++;
    if (values.json) {
      console.log(JSON.stringify(ev));
    } else {
      const cents = `${ev.cents > 0 ? '+' : ''}${ev.cents}`.padStart(4);
      console.log(`${fmt(ev.start)}s ${fmt(ev.duration)}s  ${ev.label.padEnd(4)} ${ev.solfege.padEnd(6)} ${ev.freq.toFixed(1).padStart(7)} Hz ${cents} cents`);
    }
  }
}

if (!values.json) console.log('  inicio  duración  nota solfeo  frecuencia  afinación');
let leftover = Buffer.alloc(0);
ff.stdout.on('data', (chunk) => {
  const buf = leftover.length ? Buffer.concat([leftover, chunk]) : chunk;
  const usable = buf.length - (buf.length % 4);
  leftover = buf.subarray(usable);
  // copiar a un buffer alineado para poder verlo como Float32Array
  const aligned = new Float32Array(usable / 4);
  Buffer.from(aligned.buffer).set(buf.subarray(0, usable));
  print(engine.push(aligned).events);
});
ff.on('close', async (code) => {
  print(engine.flush());
  if (code !== 0) process.exit(code);
  if (!values.json) console.log(`\n${count} notas detectadas`);
  if (!techniqueTask) return;

  const { res, err } = await techniqueTask;
  if (err) {
    console.error(`Error clasificando técnicas: ${err.message}`);
    process.exit(1);
  }
  if (values.json) {
    console.log(JSON.stringify({ type: 'techniques', ...res }));
  } else {
    const activeText = res.active.length
      ? res.active.map((a) => `${a.technique} (${a.probability.toFixed(2)})`).join(', ')
      : 'ninguna';
    const probsText = Object.entries(res.probabilities)
      .sort((a, b) => b[1] - a[1])
      .map(([cls, p]) => `${cls}: ${p.toFixed(2)}`)
      .join(', ');
    console.log(`Técnicas detectadas: ${activeText}`);
    console.log(`Probabilidades: ${probsText}`);
  }
});
