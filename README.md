# ♪ ToNotes

**Plataforma de práctica musical en el navegador.** Tocas una partitura y ToNotes te sigue nota por
nota, te dice cuándo continuar y en qué notas fallas. Todo corre en tu equipo: el audio nunca sale de él.

```bash
git clone https://github.com/im4dev/ToNotes.git
cd ToNotes
npm run demo        # → http://localhost:5173
```

- **Practicar** (`/web/practice.html`): eliges pieza y modo, pulsas *Empezar* y tocas.
  - **Corrida**: te sigue sin detenerse y cuenta los errores (nota equivocada, saltada).
  - **Práctica**: si fallas, se detiene, te marca el compás al que volver (el que está ~2 s antes) y espera a
    que empieces de nuevo desde ahí. Solo avanza cuando pasas bien esa parte.
- **Detector** (`/web/`): afinador y detector de notas en vivo (copiar el orden de notas, descargar el audio).

> Una nota a la vez (melodía). Se sigue tu ritmo y se evalúa la altura de cada nota; el ritmo todavía no.

## Estructura

```
engine/    El motor: audio → notas (YIN, sin dependencias). Autocontenido: su propio package.json,
           tests, CLI y benchmarks. La rama `engine` se genera desde aquí (npm run engine:branch).
practice/  Partituras y seguimiento (lógica pura, sin interfaz, no depende del motor):
           score.js     modelo interno de partitura + formato de texto
           library.js   piezas incluidas
           follower.js  seguidor: corrida / práctica
           align.js     alineación offline de una pasada completa
           tools/       comparar.js: evalúa una grabación o secuencia contra una pieza
web/       Páginas: detector (index.html) y práctica (practice.html); mic.js compartido
```

El motor y el seguidor se comunican solo con eventos `{ midi, time, duration }`: el seguidor no sabe de
dónde vienen (micrófono, teclado MIDI, otro motor).

## Partituras

Formato de texto, fácil de escribir y de subir:

```
título: Twinkle, Twinkle, Little Star (tema)
tonalidad: La mayor
compás: 4/4
tempo: 100
La4 La4 Mi5 Mi5 | Fa#5 Fa#5 Mi5:2 | Re5 Re5 Do#5 Do#5 | Si4 Si4 La4:2 |
```

Solfeo o notación inglesa (`Do4`/`C4`, `Fa#4`, `Sib3`), `:n` = duración en pulsos (`:2`, `:0.5`, `:1/2`),
`R` = silencio, `|` = barra de compás. Cada compás se valida (se permite anacrusa).

Incluidas: *Twinkle*, *Lightly Row* y *Song of the Wind* (Suzuki libro 1; melodías tradicionales de dominio
público, transcritas para este proyecto) y el *Himno a la alegría* (pieza de prueba).

## Desarrollo

```bash
npm test                                              # motor + práctica
node practice/tools/comparar.js twinkle --audio toma.wav [--modo practica]
node practice/tools/comparar.js himno-alegria --secuencia "Fa#4 Fa#4 Sol4 …"
npm run engine:branch                                 # (re)genera la rama `engine` desde engine/
```

Más sobre el motor (API, benchmarks, limitaciones): [engine/README.md](engine/README.md).

## Hoja de ruta

- [x] **F0** Reorganización: `engine/` autocontenido, `practice/`, `web/`
- [x] **F1** Modelo de partitura, formato de texto y biblioteca inicial
- [x] **F2** Seguidor en modo corrida (con tolerancia a los límites del detector)
- [x] **F3** Modo práctica (retroceso al compás ~2 s antes y espera)
- [x] **F4** Página de práctica
- [ ] **F5** Registro de sesiones y progreso por pieza
- [ ] **F6** Partitura en pentagrama
- [ ] **F7** Subir partituras (texto, MusicXML; luego PDF/foto e IA)
- [ ] **F8** Tempo fijo con metrónomo y evaluación del ritmo
- [ ] **F9** Cuentas, progreso en la nube, vista del profesor

## Licencia

[MIT](LICENSE)
