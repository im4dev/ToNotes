// Página de práctica: micrófono → motor → seguidor de partitura → indicaciones al alumno.

import { createNoteEngine, INSTRUMENT_PRESETS, noteFromMidi } from '../engine/src/index.js';
import { LIBRARY } from '../practice/library.js';
import { createFollower } from '../practice/follower.js';
import { openMic, micErrorMessage } from './mic.js';

const $ = (id) => document.getElementById(id);
const ui = {
  piece: $('piece'), mode: $('mode'), instrument: $('instrument'), notation: $('notation'), toggle: $('toggle'),
  info: $('info'), banner: $('banner'), message: $('message'), detail: $('detail'),
  okCount: $('okCount'), errCount: $('errCount'), progress: $('progress'), heard: $('heard'),
  score: $('score'), summary: $('summary'), status: $('status'),
};

for (const s of LIBRARY) ui.piece.add(new Option(s.title, s.id));
for (const [key, p] of Object.entries(INSTRUMENT_PRESETS)) ui.instrument.add(new Option(p.label, key));

// ---------- configuración recordada (compartida con el detector) ----------

const SETTINGS_KEY = 'tonotes:settings';
const load = () => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}'); } catch { return {}; } };
const saved = load();
for (const k of ['piece', 'mode', 'instrument', 'notation']) {
  if (saved[k] != null && [...ui[k].options].some((o) => o.value === saved[k])) ui[k].value = saved[k];
}
function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...load(), piece: ui.piece.value, mode: ui.mode.value, instrument: ui.instrument.value, notation: ui.notation.value }));
  } catch { /* sin almacenamiento */ }
}

// ---------- nombres de notas ----------

function names(midi) {
  const n = noteFromMidi(midi, { flats: load().accidentals === 'flats' });
  const oct = String(n.octave);
  return ui.notation.value === 'solfege' ? { main: n.solfege.slice(0, -oct.length), octave: oct } : { main: n.name, octave: oct };
}
const noteHTML = (midi) => { const n = names(midi); return `${n.main}<sub>${n.octave}</sub>`; };
const noteText = (midi) => { const n = names(midi); return n.main + n.octave; };

// ---------- estado ----------

let score = null;       // partitura elegida
let follower = null;
let engine = null;
let mic = null;
let chips = [];         // elemento de cada nota tocable (índice del seguidor)
let rewindMeasure = null;

function selectedScore() { return LIBRARY.find((s) => s.id === ui.piece.value) ?? LIBRARY[0]; }

function renderScore() {
  score = selectedScore();
  follower = createFollower(score, { mode: ui.mode.value });
  const s = score;
  ui.info.textContent = [s.key, `${s.time.join('/')}`, `tempo ${s.tempo}`, `${follower.targets.length} notas`, s.source].filter(Boolean).join(' · ');
  ui.score.innerHTML = '';
  chips = [];
  let target = 0;
  for (const m of s.measures) {
    const box = document.createElement('div');
    box.className = 'measure';
    box.dataset.measure = m.number;
    box.innerHTML = `<small>${m.number}</small>`;
    const end = s.measures.find((x) => x.number === m.number + 1)?.firstNote ?? s.notes.length;
    for (const n of s.notes.slice(m.firstNote, end)) {
      const chip = document.createElement('span');
      chip.className = n.rest ? 'chip rest' : 'chip';
      chip.style.setProperty('--beats', n.beats);
      chip.innerHTML = n.rest ? '𝄽' : noteHTML(n.midi);
      if (!n.rest) chips[target++] = chip;
      box.append(chip);
    }
    ui.score.append(box);
  }
  rewindMeasure = null;
  playedNotes = [];
  ui.summary.hidden = true;
  update();
}

/** Refleja el estado del seguidor en la partitura y los contadores. */
function update() {
  const { results, index, status } = follower.state;
  const summary = follower.summary();
  results.forEach((r, i) => {
    const c = chips[i];
    c.classList.toggle('ok', r.status === 'acierto');
    c.classList.toggle('error', r.status === 'error');
    c.classList.toggle('skipped', r.status === 'saltada');
    c.classList.toggle('current', i === index && status !== 'terminado' && !!mic);
    if (r.errors > 0) c.dataset.errors = r.errors; else delete c.dataset.errors;
  });
  for (const box of ui.score.children) box.classList.toggle('rewind', Number(box.dataset.measure) === rewindMeasure && status === 'esperando');
  ui.okCount.textContent = summary.firstTry;
  ui.errCount.textContent = summary.errors;
  ui.progress.textContent = `${Math.min(index, follower.targets.length)} / ${follower.targets.length}`;
  if (mic && chips[index]) chips[index].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function say(message, detail = '', tone = 'info') {
  ui.message.textContent = message;
  ui.detail.textContent = detail;
  ui.banner.dataset.tone = tone;
}

function expectedText() {
  const t = follower.state.expected;
  return t ? `${noteText(t.midi)} (compás ${t.measure})` : '';
}

// ---------- reacción a lo que pasa ----------

function handle(feedback) {
  for (const f of feedback) {
    if (f.type === 'acierto') {
      const next = follower.state.expected;
      if (next) say(`Siguiente: ${noteText(next.midi)}`, `compás ${next.measure}`, 'ok');
    } else if (f.type === 'error') {
      const exp = noteText(f.expected);
      const msg = f.kind === 'saltada' ? `Te saltaste ${exp}` : `Era ${exp}${f.played != null ? `, tocaste ${noteText(f.played)}` : ''}`;
      say(`✗ ${msg}`, ui.mode.value === 'corrida' ? `Sigue: ${expectedText()}` : '', 'bad');
    } else if (f.type === 'retroceso') {
      rewindMeasure = f.measure;
      const start = noteText(follower.targets[f.to].midi);
      say(`${ui.message.textContent} — vuelve al compás ${f.measure}`, `Para un momento y empieza de nuevo desde ${start}.`, 'wait');
    } else if (f.type === 'continuar') {
      rewindMeasure = null;
      say('¡Bien! Sigue', `Siguiente: ${expectedText()}`, 'ok');
    } else if (f.type === 'fin') {
      finish(f.summary);
    }
  }
  if (feedback.length) update();
}

function onAudio(samples) {
  if (!engine) return;
  const { frames, events } = engine.push(samples);
  const fb = [];
  for (const ev of events) {
    if (ev.type === 'noteoff' && ev.duration >= 0.06) playedNotes.push(ev);
    fb.push(...(ev.type === 'noteon' ? follower.noteOn(ev) : follower.noteOff(ev)));
  }
  if (frames.length) fb.push(...follower.tick(frames[frames.length - 1].time));
  const cur = engine?.currentNote;
  ui.heard.innerHTML = cur ? noteHTML(cur.midi) : '—';
  handle(fb);
}

let playedNotes = [];

function expressionSummaryHtml() {
  const withM = playedNotes.filter((n) => n.metrics);
  if (!withM.length) return '';
  const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const iois = withM.map((n) => n.metrics.ioi).filter((v) => v !== null && v > 0);
  const nps = iois.length ? (1 / avg(iois)).toFixed(2) : '—';
  const cents = avg(withM.map((n) => Math.abs(n.cents))).toFixed(1);
  const stab = avg(withM.map((n) => n.metrics.stabilityCents)).toFixed(1);
  const db = avg(withM.map((n) => n.metrics.peakDb)).toFixed(1);
  const atk = Math.round(avg(withM.map((n) => n.metrics.attackMs)));
  const vib = withM.filter((n) => n.metrics.vibrato.present).length;
  return `<p><b>Expresividad:</b> velocidad ${nps} n/s · afinación ±${cents}¢ · estabilidad ±${stab}¢ · volumen ${db} dB · ataque ${atk} ms · vibrato en ${vib} notas</p>`;
}

function finish(s) {
  stop();
  const pct = Math.round(100 * s.accuracy);
  const trouble = s.trouble.map((x) => `<li>Compás ${x.measure}: ${noteText(x.midi)} — ${x.errors} ${x.errors === 1 ? 'error' : 'errores'}</li>`).join('');
  const detail = ui.mode.value === 'practica'
    ? `${s.corrected} corregidas tras fallar · ${s.errors} errores en total`
    : `${s.wrong} equivocadas · ${s.skipped} saltadas`;
  ui.summary.innerHTML = `
    <h2>${score.title} — terminado</h2>
    <div class="big">${pct}%</div>
    <p>${s.firstTry} de ${s.total} notas bien a la primera · ${detail} · ${Math.round(s.seconds)} s</p>
    ${expressionSummaryHtml()}
    ${trouble ? `<p><b>Para repasar:</b></p><ul>${trouble}</ul>` : '<p>¡Sin errores! 🎉</p>'}
    <div class="row"><button id="again" type="button">Repetir</button></div>`;
  ui.summary.hidden = false;
  $('again').addEventListener('click', () => { renderScore(); start(); });
  say(pct === 100 ? '¡Perfecto!' : `Terminaste: ${pct}% bien a la primera`, 'Mira el resumen abajo.', pct >= 90 ? 'ok' : 'info');
  ui.summary.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// ---------- micrófono ----------

async function start() {
  try {
    if (follower.state.status !== 'listo') renderScore();
    mic = await openMic(onAudio);
    const p = INSTRUMENT_PRESETS[ui.instrument.value];
    engine = createNoteEngine({ sampleRate: mic.sampleRate, minFreq: p.minFreq, maxFreq: p.maxFreq, a4: Number(load().a4) || 440 });
    ui.toggle.textContent = 'Detener';
    ui.toggle.setAttribute('aria-pressed', 'true');
    for (const el of [ui.piece, ui.mode]) el.disabled = true;
    ui.status.textContent = '';
    say(`Toca la primera nota: ${expectedText()}`, 'Hasta entonces ignoro lo que suene (puedes afinar).', 'info');
    update();
  } catch (err) {
    ui.status.textContent = micErrorMessage(err);
    ui.status.classList.add('error');
    stop();
  }
}

function stop() {
  if (engine && follower) for (const ev of engine.flush()) handle(follower.noteOff(ev));
  mic?.close();
  mic = null;
  engine = null;
  ui.toggle.textContent = 'Empezar';
  ui.toggle.setAttribute('aria-pressed', 'false');
  for (const el of [ui.piece, ui.mode]) el.disabled = false;
  ui.heard.textContent = '—';
  if (follower) update();
}

ui.toggle.addEventListener('click', () => (mic ? stop() : start()));
for (const el of [ui.piece, ui.mode]) el.addEventListener('change', () => { saveSettings(); renderScore(); say('Pulsa «Empezar» cuando estés listo.'); });
ui.instrument.addEventListener('change', saveSettings);
ui.notation.addEventListener('change', () => { saveSettings(); const st = follower.state; renderScore(); if (st.status !== 'listo') say('Pieza reiniciada al cambiar la notación.'); });

renderScore();
