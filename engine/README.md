# ♪ ToNotes

**Detección de notas musicales en tiempo real, para cualquier instrumento.**
Le das audio y te devuelve qué nota suena, cuándo empezó, cuánto duró y qué tan afinada está.
Un La de piano y un La de violín son la misma nota (440 Hz); ToNotes escucha la fundamental e ignora el timbre.

- 🎯 **Preciso** — ±3 cents de E1 (41 Hz) a C8 (4186 Hz), sin errores de octava.
- ⚡ **Tiempo real** — una nota se confirma en ~40–80 ms según el instrumento.
- 🌐 **Corre en el navegador** — el audio nunca sale del equipo del usuario. También en Node.
- 📦 **Sin dependencias** — JavaScript puro, ~8 KB comprimido.

> Estado: **v0.1, monofónico** (una nota a la vez: voz, violín, vientos, guitarra o piano nota por nota).

---

## Probarlo en 30 segundos

```bash
git clone https://github.com/im4dev/ToNotes.git
cd ToNotes
npm run demo        # desde la raíz del repositorio (la demo vive en web/)
```

Abre **http://localhost:5173**, pulsa **Escuchar**, permite el micrófono y toca o canta una nota.
Verás la nota, una aguja de afinación en cents y el historial de lo que tocaste.
**Copiar orden** copia la secuencia de notas y **Descargar audio** guarda en WAV lo que captó el micrófono
(útil para reproducir un problema offline con `bin/tonotes.js` o los benchmarks).

> El micrófono solo funciona en `localhost` o con `https://`. Para probar desde el celular necesitas servir la demo con HTTPS.

Analizar un archivo de audio (requiere [ffmpeg](https://ffmpeg.org)):

```bash
node bin/tonotes.js grabacion.mp3 --instrumento violin
```

```
  inicio  duración  nota solfeo  frecuencia  afinación
   0.01s    0.44s  E4   Mi4      329.6 Hz    0 cents
   0.56s    0.38s  F#4  Fa#4     370.0 Hz    0 cents
```

---

## Uso como librería

```js
import { createNoteEngine, INSTRUMENT_PRESETS } from 'tonotes';

const engine = createNoteEngine({
  sampleRate: 48000,               // obligatorio
  ...INSTRUMENT_PRESETS.violin,    // minFreq / maxFreq del instrumento
  a4: 440,                         // afinación de referencia
});

// Llama a push() con cada trozo de audio que llegue (de cualquier tamaño).
const { frames, events } = engine.push(samples);  // samples: Float32Array mono en [-1, 1]

for (const ev of events) {
  if (ev.type === 'noteon')  console.log('empieza', ev.solfege);              // "La4"
  if (ev.type === 'noteoff') console.log('termina', ev.label, ev.duration, ev.cents);
}

engine.flush();  // al detener: cierra la nota que esté sonando
```

En el navegador, el audio del micrófono se obtiene con un `AudioWorklet`; mira [`web/mic.js`](../web/mic.js) y [`web/app.js`](../web/app.js) para un ejemplo completo.

### Entrada

| Opción | Default | Qué hace |
|---|---|---|
| `sampleRate` | — | Frecuencia de muestreo del audio (**obligatoria**). |
| `minFreq` / `maxFreq` | 40 / 4200 Hz | Rango a detectar. Más estrecho = menos latencia y menos errores. |
| `a4` | 440 | Afinación de referencia (442, 432…). |
| `flats` | `false` | Nombrar con bemoles (Sib) en lugar de sostenidos (La#). |
| `silenceDb` | -70 | Por debajo de este nivel no se analiza. |
| `minClarity` | 0.8 | Qué tan "limpio" debe ser el tono para empezar una nota. |
| `attackFrames` | 3 | Cuadros seguidos para confirmar una nota (filtra chasquidos). |

Presets en `INSTRUMENT_PRESETS`: `general`, `piano`, `guitarra`, `bajo`, `voz`, `violin`, `flauta`, `ukulele`.

### Salida

**`frames`** — un análisis cada ~10 ms (para afinadores y gráficas):

```js
{ time: 1.234, db: -32.1, attackDb: -30.8, rms: 0.025,
  freq: 440.8, clarity: 0.97, voiced: true,
  note: { label: 'A4', solfege: 'La4', midi: 69, cents: 3.1, ... } }   // null si no hay tono claro
```

**`events`** — notas confirmadas (para comparar contra una partitura):

```js
{ type: 'noteon',  time: 1.20, midi: 69, label: 'A4', solfege: 'La4', name: 'A', octave: 4, pitchClass: 9,
  cause: 'legato' }   // qué regla creó la nota: inicio | legato | reataque | claridad | valle | valle-leve

{ type: 'noteoff', time: 1.85, start: 1.20, duration: 0.65,
  midi: 69, label: 'A4', solfege: 'La4', freq: 440.8, cents: 3 }   // freq y cents: mediana de toda la nota
```

| Método / propiedad | |
|---|---|
| `push(samples)` | Procesa audio; devuelve `{ frames, events }`. |
| `flush()` | Cierra la nota en curso; devuelve sus eventos. |
| `reset()` | Vuelve al estado inicial. |
| `currentNote` | Nota que suena ahora (o `null`). |
| `latency` | Latencia de análisis en segundos (la confirmación suma `attackFrames` × ~10 ms). |

También se exportan las piezas sueltas: `createPitchDetector` (frecuencia de un bloque de audio), `createNoteTracker`, `freqToMidi`, `midiToFreq`, `noteFromMidi` y `describeFrequency`.

---

## Cómo funciona

```
audio ──► ventana deslizante ──► YIN (FFT) ──► frecuencia + claridad ──► tracker ──► noteon / noteoff
          cada ~10 ms                                                       │
                                                                            └─ histéresis, legato, re-ataques,
                                                                               piso de ruido adaptativo
```

1. **Detector de tono** ([`src/pitch.js`](src/pitch.js)) — algoritmo [YIN](http://audition.ens.fr/adc/pdf/2002_JASA_YIN.pdf) calculado con FFT, con verificación de sub-octava (fundamentales débiles como el cello) e interpolación sobre varios períodos para precisión en agudos.
2. **Tracker** ([`src/tracker.js`](src/tracker.js)) — convierte la frecuencia de cada instante en notas: tolera vibrato (±35 cents), detecta cambios legato sin silencio, cuenta las notas repetidas con un nivel de ataque de corto plazo y no inventa notas con el ruido ni con resonancias que se apagan.

## Desarrollo

```bash
npm test          # (dentro de engine/) 34 tests: timbres sintéticos, ruido, vibrato, cuerda pulsada, re-ataques…
```

Benchmarks:

```bash
node bench/fast.js                     # pasajes rápidos sintéticos: piano/violín/guitarra, 90–150 bpm,
                                       # dinámica variable, sala y ruido (verdad exacta)
node bench/iowa.js <carpeta-con-aiff>  # escalas reales de la Univ. de Iowa (MIS)


# Cualquier grabación propia: primero una transcripción de referencia offline (pYIN)…
pip install librosa
python bench/referencia.py grabacion.wav --min 180 --max 3600 > referencia.json
# …y luego coincidencia + estabilidad (desfases, volumen, parlante simulado)
node bench/real.js grabacion.wav referencia.json --instrumento violin --verbose
```

> Las grabaciones de prueba no se versionan: guárdalas en `bench/data/` (ignorado por git).

```
src/    motor (index, pitch, tracker, notes, fft)
bin/    CLI para archivos de audio
bench/  benchmarks (sintéticos y con grabaciones reales)
test/   tests y generador de señales sintéticas
```

Este directorio es autocontenido: la rama `engine` del repositorio se genera a partir de él
(`npm run engine:branch` desde la raíz).

## Limitaciones

- **Una nota a la vez.** Los acordes, las **dobles cuerdas** del violín y la música con acompañamiento (piano, orquesta) necesitan otro enfoque y están en la hoja de ruta. Con dos notas a la vez, el detector suele reportar su "fundamental común" (p. ej. La4 + Mi5 → La3).
- Notas repetidas de piano muy rápidas y suaves (sin golpe de ataque marcado) pueden contarse como una.
- Instrumentos **inarmónicos** (campanas, percusión) no tienen una nota clara que detectar.
- En ambientes muy ruidosos baja la claridad y el motor prefiere no detectar antes que inventar.

## Hoja de ruta

- [ ] Polifonía (acordes, dobles cuerdas) con un modelo en el navegador.
- [ ] Afinación de referencia automática (grabaciones afinadas altas o bajas).

El seguimiento de partituras (comparar contra lo esperado, contar errores) vive fuera del motor, en `practice/`.

## Licencia

[MIT](LICENSE)
