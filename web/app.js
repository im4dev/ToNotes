// Demo de ToNotes: micrófono → AudioWorklet → motor → interfaz.

import { createNoteEngine, INSTRUMENT_PRESETS, noteFromMidi } from '../engine/src/index.js';
import { openMic, micErrorMessage, encodeWav } from './mic.js';

const $ = (id) => document.getElementById(id);
const ui = {
  instrument: $('instrument'), a4: $('a4'), notation: $('notation'), accidentals: $('accidentals'),
  toggle: $('toggle'), note: $('note'), alt: $('alt'), needle: $('needle'), cents: $('cents'),
  level: $('level'), status: $('status'), history: $('history'), count: $('count'),
  copy: $('copy'), clear: $('clear'), more: $('more'), download: $('download'),
};

// Audio crudo de la última escucha, para descargarlo y analizarlo offline (máx. 5 min).
const MAX_RECORD_SECONDS = 300;
let recorded = [];       // Float32Array[] tal como llegan del micrófono
let recordedLength = 0;
let recordedRate = 48000;

const MAX_HISTORY = 40;  // fichas visibles; la lista completa se guarda para copiarla
let audio = null;        // micrófono abierto: { sampleRate, close() }
let engine = null;
let lastFrame = null;    // último cuadro analizado (para la aguja)
let shownMidi = null;    // nota grande mostrada
const played = [];       // todas las notas terminadas (eventos noteoff), en orden

for (const [key, p] of Object.entries(INSTRUMENT_PRESETS)) {
  ui.instrument.add(new Option(`${p.label} (${p.minFreq}–${p.maxFreq} Hz)`, key));
}

// La configuración se recuerda entre visitas (instrumento, afinación, notación, alteraciones).
const SETTINGS_KEY = 'tonotes:settings';
const SETTINGS = ['instrument', 'a4', 'notation', 'accidentals'];
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}');
  for (const k of SETTINGS) {
    if (saved[k] == null) continue;
    const el = ui[k];
    if (el.tagName !== 'SELECT' || [...el.options].some((o) => o.value === saved[k])) el.value = saved[k];
  }
} catch { /* almacenamiento no disponible: se usan los valores por defecto */ }
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(Object.fromEntries(SETTINGS.map((k) => [k, ui[k].value])))); } catch { /* sin almacenamiento */ }
}
for (const k of SETTINGS) ui[k].addEventListener('change', saveSettings);

// ---------- nombres de nota según las preferencias ----------

function names(midi) {
  const n = noteFromMidi(midi, { flats: ui.accidentals.value === 'flats' });
  const oct = String(n.octave);
  const solfege = n.solfege.slice(0, -oct.length);
  return ui.notation.value === 'solfege'
    ? { main: solfege, other: n.label, octave: oct }
    : { main: n.name, other: n.solfege, octave: oct };
}

function noteHTML(midi) {
  const { main, octave } = names(midi);
  return `${main}<sub>${octave}</sub>`;
}

// ---------- motor ----------

function buildEngine() {
  if (!audio) return;
  const preset = INSTRUMENT_PRESETS[ui.instrument.value];
  const a4 = Number(ui.a4.value) || 440;
  engine = createNoteEngine({ sampleRate: audio.sampleRate, minFreq: preset.minFreq, maxFreq: preset.maxFreq, a4 });
  lastFrame = null;
}

function onAudio(samples) {
  if (!engine) return;
  if (recordedLength < MAX_RECORD_SECONDS * recordedRate) {
    recorded.push(samples);
    recordedLength += samples.length;
  }
  const { frames, events } = engine.push(samples);
  if (frames.length) lastFrame = frames[frames.length - 1];
  for (const ev of events) {
    if (ev.type === 'noteon') noteStarted(ev);
    else if (ev.type === 'noteoff') noteEnded(ev);
  }
}

// ---------- interfaz ----------

// La ficha aparece al EMPEZAR la nota (resaltada mientras suena); al terminar se completan
// su duración y afinación. Así el historial va al ritmo de lo que se toca.
function noteStarted(ev) {
  played.push({ midi: ev.midi, start: ev.time, duration: null, cents: null, metrics: null });
  renderHistory();
}

function noteEnded(ev) {
  const i = played.findLastIndex((n) => n.duration === null && n.midi === ev.midi);
  if (i < 0) return;
  if (ev.duration < 0.06) played.splice(i, 1); // fragmento muy corto: ruido de ataque
  else Object.assign(played[i], { duration: ev.duration, cents: ev.cents, metrics: ev.metrics ?? null });
  renderHistory();
}

function renderHistory() {
  ui.count.textContent = String(played.length);
  ui.copy.disabled = ui.clear.disabled = !played.length;
  ui.more.hidden = played.length <= MAX_HISTORY;
  ui.more.textContent = `Mostrando las últimas ${MAX_HISTORY} de ${played.length}. «Copiar orden» copia todas.`;
  if (!played.length) {
    ui.history.innerHTML = '<li class="empty">Aún no hay notas.</li>';
    return;
  }
  ui.history.innerHTML = played.slice(-MAX_HISTORY).reverse().map((ev) => {
    if (ev.duration === null) return `<li class="live"><b>${noteHTML(ev.midi)}</b><small>sonando…</small></li>`;
    const sign = ev.cents > 0 ? '+' : ev.cents < 0 ? '−' : '±';
    const m = ev.metrics;
    const extra = m
      ? ` · ±${m.stabilityCents}¢ · ${m.peakDb} dB · ${m.attackMs} ms${m.vibrato.present ? ` · vib ${m.vibrato.rateHz} Hz` : ''}`
      : '';
    return `<li><b>${noteHTML(ev.midi)}</b><small>${ev.duration.toFixed(2)} s · ${sign}${Math.abs(ev.cents)}¢${extra}</small></li>`;
  }).join('');
}

function centsColor(c) {
  const a = Math.abs(c);
  return a <= 10 ? 'var(--ok)' : a <= 25 ? 'var(--warn)' : 'var(--bad)';
}

function render() {
  requestAnimationFrame(render);
  if (!audio) return;
  const f = lastFrame;
  ui.level.style.width = f ? `${Math.max(0, Math.min(100, ((f.db + 70) / 70) * 100))}%` : '0%';

  const current = engine?.currentNote;
  if (current) {
    if (current.midi !== shownMidi) {
      shownMidi = current.midi;
      ui.note.innerHTML = noteHTML(current.midi);
      ui.alt.textContent = names(current.midi).other;
    }
    ui.note.classList.remove('idle');
    // La aguja usa el cuadro más reciente si corresponde a la nota que suena.
    if (f?.note && f.note.midi === current.midi) {
      const c = Math.max(-50, Math.min(50, f.note.cents));
      ui.needle.style.setProperty('--cents', c);
      ui.needle.style.setProperty('--c', centsColor(c));
      ui.cents.textContent = `${c > 0 ? '+' : ''}${Math.round(c)} cents · ${f.freq.toFixed(1)} Hz`;
    }
  } else {
    ui.note.classList.add('idle');
    ui.needle.style.setProperty('--c', 'var(--muted)');
  }
}
requestAnimationFrame(render);

function setStatus(msg, isError = false) {
  ui.status.textContent = msg;
  ui.status.classList.toggle('error', isError);
}

function refreshNames() {
  if (shownMidi !== null) {
    ui.note.innerHTML = noteHTML(shownMidi);
    ui.alt.textContent = names(shownMidi).other;
  }
  renderHistory();
}

// ---------- micrófono ----------

async function start() {
  try {
    audio = await openMic(onAudio);
    recorded = [];
    recordedLength = 0;
    recordedRate = audio.sampleRate;
    ui.download.disabled = true;
    buildEngine();
    ui.toggle.textContent = 'Detener';
    ui.toggle.setAttribute('aria-pressed', 'true');
    ui.alt.textContent = 'Escuchando…';
    setStatus(`Micrófono activo · ${audio.sampleRate} Hz · latencia de análisis ≈ ${Math.round(engine.latency * 1000)} ms`);
  } catch (err) {
    setStatus(micErrorMessage(err), true);
    stop();
  }
}

function stop() {
  if (engine) for (const ev of engine.flush()) if (ev.type === 'noteoff') noteEnded(ev);
  audio?.close();
  audio = null;
  engine = null;
  lastFrame = null;
  ui.download.disabled = recordedLength === 0;
  ui.toggle.textContent = 'Escuchar';
  ui.toggle.setAttribute('aria-pressed', 'false');
  ui.note.classList.add('idle');
  ui.level.style.width = '0%';
  if (!ui.status.classList.contains('error')) setStatus('');
}

// ---------- copiar / limpiar ----------

/** Orden de notas, de la primera a la última, con la notación elegida: "Do4 Re4 Mi4". */
function sequenceText() {
  return played.map((ev) => { const n = names(ev.midi); return n.main + n.octave; }).join(' ');
}

let copyTimer;
async function copySequence() {
  const label = 'Copiar orden';
  try {
    await navigator.clipboard.writeText(sequenceText());
    ui.copy.textContent = `Copiado ✓ (${played.length})`;
  } catch {
    ui.copy.textContent = 'No se pudo copiar';
  }
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { ui.copy.textContent = label; }, 1800);
}

function clearHistory() {
  played.length = 0;
  renderHistory();
}

// ---------- descargar audio ----------

function downloadAudio() {
  if (!recordedLength) return;
  const url = URL.createObjectURL(encodeWav(recorded, recordedLength, recordedRate));
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  const a = Object.assign(document.createElement('a'), { href: url, download: `tonotes-${stamp}.wav` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

ui.download.addEventListener('click', downloadAudio);
ui.copy.addEventListener('click', copySequence);
ui.clear.addEventListener('click', clearHistory);
ui.toggle.addEventListener('click', () => (audio ? stop() : start()));
ui.instrument.addEventListener('change', buildEngine);
ui.a4.addEventListener('change', buildEngine);
ui.notation.addEventListener('change', refreshNames);
ui.accidentals.addEventListener('change', refreshNames);
