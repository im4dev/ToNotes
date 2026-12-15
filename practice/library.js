// Biblioteca completa de partituras (formato de texto de score.js).
//
// Incluye:
// - Sección «Escala de Sol»: 24 estudios progresivos en 4 niveles de complejidad para violín
//   (afinación, tonalidad, ritmo/arco, digitación, intervalos, cruces de cuerda y velocidad).
// - Sección «Repertorio»: 8 melodías clásicas y tradicionales de dominio público.

import { parseScore } from './score.js';

export const SECTIONS = [
  { id: 'escala-sol', label: 'Escala de Sol', description: '24 estudios progresivos en Sol mayor (violín, 1ª posición).' },
  { id: 'repertorio', label: 'Repertorio', description: 'Melodías clásicas y tradicionales de dominio público.' },
];

export const LEVELS = {
  1: { id: 1, name: 'Nivel 1 · Iniciación', short: 'Nivel 1', tone: 'l1' },
  2: { id: 2, name: 'Nivel 2 · Básico', short: 'Nivel 2', tone: 'l2' },
  3: { id: 3, name: 'Nivel 3 · Intermedio', short: 'Nivel 3', tone: 'l3' },
  4: { id: 4, name: 'Nivel 4 · Avanzado', short: 'Nivel 4', tone: 'l4' },
};

export const LIBRARY_TEXT = {
  // ===================== ESCALA DE SOL · NIVEL 1 (6 estudios) =====================
  'sol-escala-1oct': `
título: Escala de Sol · 1 octava (afinación base)
compositor: Estudio ToNotes
fuente: Escala de Sol mayor · 1ª posición (cuerdas Sol y Re)
sección: escala-sol
nivel: 1
enfoque: Afinación
tonalidad: Sol mayor
compás: 4/4
tempo: 64
rango_tempo: 52-84
arco: Détaché amplio (todo el arco)
dinámica: mf
objetivo: Estabilizar la afinación de la 1ª octava (Sol3–Sol4) y sentir el patrón 1 — 2·3 con 2º dedo alto.
consejo: Mantén el 2º dedo pegado al 3º en ambas cuerdas: Si3 junto a Do4 (cuerda Sol) y Fa♯4 junto a Sol4 (cuerda Re).
consejo: Escucha la resonancia de Sol3 al aire al llegar a Sol4 (octava justa) para verificar tu 3er dedo.
Sol3:2[dn,mf] La3:2[up] | Si3:2[dn] Do4:2[up] | Re4:2[dn] Mi4:2[up] | Fa#4:2[dn] Sol4:2[up] |
Sol4:2[dn] Fa#4:2[up] | Mi4:2[dn] Re4:2[up] | Do4:2[dn] Si3:2[up] | La3:2[dn] Sol3:2[up] |
Sol3[dn] La3[up] Si3[dn] Do4[up] | Re4[dn] Mi4[up] Fa#4[dn] Sol4[up] |
Sol4[dn] Fa#4[up] Mi4[dn] Re4[up] | Do4[dn] Si3[up] La3[dn] Sol3[up] |
`,
  'sol-escala-2oct': `
título: Escala de Sol · 2 octavas (cambio de patrón)
compositor: Estudio ToNotes
fuente: Escala de Sol mayor · 1ª posición (4 cuerdas)
sección: escala-sol
nivel: 1
enfoque: Tonalidad
tonalidad: Sol mayor
compás: 4/4
tempo: 72
rango_tempo: 56-96
arco: Détaché parejo en la mitad del arco
dinámica: mf
objetivo: Recorrer las 4 cuerdas (Sol3–Sol5) dominando el cambio de 2º dedo alto a 2º dedo bajo al pasar a cuerda La.
consejo: Cuerdas Sol y Re usan patrón 1 — 2·3 (Si3 y Fa♯4 altos). Cuerdas La y Mi cambian a 1·2 — 3 (Do5 y Sol5 bajos).
consejo: Deja los dedos anteriores puestos al subir para construir un marco estable de mano izquierda.
Sol3[dn,mf] La3[up] Si3[dn] Do4[up] | Re4[dn] Mi4[up] Fa#4[dn] Sol4[up] |
La4[dn] Si4[up] Do5[dn] Re5[up] | Mi5[dn] Fa#5[up] Sol5:2[dn,-] |
Sol5[up] Fa#5[dn] Mi5[up] Re5[dn] | Do5[up] Si4[dn] La4[up] Sol4[dn] |
Fa#4[up] Mi4[dn] Re4[up] Do4[dn] | Si3[up] La3[dn] Sol3:2[up,-] |
`,
  'sol-pedales-tonica': `
título: Pedales de tónica y sensible (oído tonal)
compositor: Estudio ToNotes
fuente: Entrenamiento auditivo en Sol mayor
sección: escala-sol
nivel: 1
enfoque: Afinación
tonalidad: Sol mayor
compás: 4/4
tempo: 68
rango_tempo: 56-88
arco: Legato suave (2 notas por arco)
dinámica: mp
objetivo: Afinar cada grado de la escala comparándolo constantemente contra la tónica (Sol) y la dominante (Re).
consejo: Siente la atracción de la sensible (Fa♯) resolviendo bien pegada hacia arriba sobre Sol4 y Sol5.
consejo: Mantén el arco continuo y relajado dentro de cada ligadura de 2 notas.
(Sol3[dn,mp] La3) (Sol3[up] Si3) | (Sol3[dn] Do4) (Sol3[up] Re4) |
(Re4[dn] Mi4) (Re4[up] Fa#4) | (Fa#4[dn] Sol4) Sol4:2[up,-] |
(Sol4[dn,mf] La4) (Sol4[up] Si4) | (Sol4[dn] Do5) (Sol4[up] Re5) |
(Sol4[dn] Mi5) (Sol4[up] Fa#5) | (Fa#5[dn] Sol5) Sol5:2[up,-] |
(Sol5[dn,mp] Fa#5) (Sol5[up] Re5) | (Sol4[dn] Fa#4) Sol4:2[up,-] |
`,
  'sol-cuerdas-y-1er-dedo': `
título: Cuerdas al aire y 1er dedo (marco base)
compositor: Estudio ToNotes
fuente: Fundamentos de mano izquierda en Sol mayor
sección: escala-sol
nivel: 1
enfoque: Digitación
tonalidad: Sol mayor
compás: 4/4
tempo: 66
rango_tempo: 54-84
arco: Détaché lento y constante
dinámica: mf
objetivo: Fijar la posición exacta del 1er dedo (tono entero desde la cuerda al aire) en las 4 cuerdas del violín.
consejo: Comprueba que La3, Mi4, Si4 y Fa♯5 caigan exactamente un tono por encima de cada cuerda al aire.
consejo: Mantén el pulgar relajado frente al 1er dedo sin apretar el mástil.
Sol3[dn,mf] La3[up] Sol3[dn] La3[up] | Sol3:2[dn] La3:2[up] |
Re4[dn] Mi4[up] Re4[dn] Mi4[up] | Re4:2[dn] Mi4:2[up] |
La4[dn] Si4[up] La4[dn] Si4[up] | La4:2[dn] Si4:2[up] |
Mi5[dn] Fa#5[up] Mi5[dn] Fa#5[up] | Mi5:2[dn] Fa#5:2[up] |
Fa#5[dn] Mi5[up] Si4[dn] La4[up] | Mi4[dn] Re4[up] La3[dn] Sol3[up] |
`,
  'sol-semitonos-clave': `
título: Semitonos clave: Si–Do y Fa♯–Sol (2º dedo)
compositor: Estudio ToNotes
fuente: Precisión de semitonos en Sol mayor
sección: escala-sol
nivel: 1
enfoque: Afinación
tonalidad: Sol mayor
compás: 4/4
tempo: 64
rango_tempo: 52-84
arco: Détaché conectado
dinámica: mp
objetivo: Aislar los dos pares de semitonos de Sol mayor (Si–Do y Fa♯–Sol) en las cuatro cuerdas.
consejo: En cuerdas Sol y Re los dedos 2 y 3 se tocan físicamente; en cuerdas La y Mi son los dedos 1 y 2 los que se tocan.
consejo: Escucha la tensión suave del semitono antes de resolver; no dejes los semitonos demasiado anchos.
La3[dn,mp] Si3[up] Do4[dn] Si3[up] | Do4[dn] Si3[up] Do4:2[dn,-] |
Mi4[dn] Fa#4[up] Sol4[dn] Fa#4[up] | Sol4[dn] Fa#4[up] Sol4:2[dn,-] |
La4[dn] Si4[up] Do5[dn] Si4[up] | Do5[dn] Si4[up] Do5:2[dn,-] |
Mi5[dn] Fa#5[up] Sol5[dn] Fa#5[up] | Sol5[dn] Fa#5[up] Sol5:2[dn,-] |
Do5[dn] Si4[up] Sol4[dn] Fa#4[up] | Sol4:2[dn,-] Sol3:2[up,-] |
`,
  'sol-sonido-largo': `
título: Notas largas y resonancia (blancas y redondas)
compositor: Estudio ToNotes
fuente: Control de sonido y afinación sostenida en Sol
sección: escala-sol
nivel: 1
enfoque: Ritmo y arco
tonalidad: Sol mayor
compás: 4/4
tempo: 60
rango_tempo: 50-76
arco: Todo el arco (sonido pleno)
dinámica: mf
objetivo: Sostener un sonido parejo del talón a la punta manteniendo la afinación inmóvil en cada grado de Sol mayor.
consejo: Divide mentalmente cada redonda en 4 cuartos de arco para no gastar todo el arco en los primeros dos tiempos.
consejo: Relaja el hombro derecho y deja que el peso natural del brazo produzca el volumen.
Sol3:4[dn,mf] | La3:2[up] Si3:2[dn] | Do4:2[up] Re4:2[dn] | Mi4:2[up] Fa#4:2[dn] |
Sol4:4[up] | La4:2[dn] Si4:2[up] | Do5:2[dn] Re5:2[up] | Mi5:2[dn] Fa#5:2[up] |
Sol5:4[dn] | Fa#5:2[up] Mi5:2[dn] | Re5:2[up] Do5:2[dn] | Si4:2[up] La4:2[dn] |
Sol4:2[up] Fa#4:2[dn] | Mi4:2[up] Re4:2[dn] | Do4:2[up] Si3:2[dn] | La3:2[up] Sol3:2[dn,-] |
`,

  // ===================== ESCALA DE SOL · NIVEL 2 (6 estudios) =====================
  'sol-arcos-ritmo': `
título: Control de arco: negras, corcheas ligadas y puntillo
compositor: Estudio ToNotes
fuente: Distribución de arco sobre escala de Sol
sección: escala-sol
nivel: 2
enfoque: Ritmo y arco
tonalidad: Sol mayor
compás: 4/4
tempo: 80
rango_tempo: 66-104
arco: Mixto (détaché + ligaduras de 2 + puntillo)
dinámica: mf
objetivo: Repartir el arco de forma equilibrada entre figuras largas, pares de corcheas ligadas y ritmos con puntillo.
consejo: En la negra con puntillo usa menos velocidad de arco al inicio para no quedarte sin arco en la corchea.
consejo: Pasa el arco recto y paralelo al puente incluso al acelerar en las corcheas.
Sol3[dn,mf] La3[up] (Si3:0.5[dn] Do4:0.5) (Re4:0.5[up] Mi4:0.5) |
Fa#4[dn] Sol4[up] (La4:0.5[dn] Si4:0.5) (Do5:0.5[up] Re5:0.5) |
Mi5:1.5[dn] Fa#5:0.5[up] Sol5:2[dn,-] |
Sol5:1.5[up] Fa#5:0.5[dn] (Mi5:0.5[up] Re5:0.5) (Do5:0.5[dn] Si4:0.5) |
(La4:0.5[up] Sol4:0.5) (Fa#4:0.5[dn] Mi4:0.5) Re4:1.5[up] Do4:0.5[dn] |
Si3[up] La3[dn] Sol3:2[up,-] |
`,
  'sol-arpegios': `
título: Arpegios de Sol mayor (I – IV – V – I)
compositor: Estudio ToNotes
fuente: Armonía funcional en Sol mayor (3/4)
sección: escala-sol
nivel: 2
enfoque: Tonalidad
tonalidad: Sol mayor
compás: 3/4
tempo: 84
rango_tempo: 68-112
arco: Détaché fluido (pulso de vals)
dinámica: mf
objetivo: Interiorizar los acordes fundamentales de Sol mayor (Sol, Do, Re) y limpiar los saltos entre cuerdas.
consejo: Prepara el dedo sobre la cuerda nueva justo antes de que el brazo derecho cambie de plano.
consejo: Escucha cómo cambia el color armónico: Sol mayor (reposo) → Do mayor (apertura) → Re mayor (tensión) → Sol.
Sol3[dn,mf] Si3[up] Re4[dn] | Sol4[up] Si4[dn] Re5[up] | Sol5:2[dn,-] Re5[up] | Si4[dn] Sol4[up] Re4[dn] |
Sol3[up,mp] Do4[dn] Mi4[up] | Sol4[dn] Do5[up] Mi5[dn] | Sol5:2[up,-] Mi5[dn] | Do5[up] Sol4[dn] Mi4[up] |
La3[dn,mf] Re4[up] Fa#4[dn] | La4[up] Re5[dn] Fa#5[up] | La5:2[dn,>] Fa#5[up] | Re5[dn] Do5[up] La4[dn] |
Si4[up,f] Re5[dn] Sol5[up] | Re5[dn] Si4[up] Sol4[dn] | Re4[up] Si3[dn] La3[up] | Sol3:3[dn,-] |
`,
  'sol-cuarto-dedo': `
título: 4º dedo vs. cuerda al aire (estabilidad de mano)
compositor: Estudio ToNotes
fuente: Estudio de meñique en Sol mayor
sección: escala-sol
nivel: 2
enfoque: Digitación
tonalidad: Sol mayor
compás: 4/4
tempo: 76
rango_tempo: 60-96
arco: Détaché centrado
dinámica: mf
objetivo: Afinar el 4º dedo (meñique) comparándolo directamente con la cuerda vecina al aire (Re4, La4, Mi5).
consejo: Acerca el codo izquierdo ligeramente hacia la derecha en cuerda Sol para que el meñique caiga redondeado sin tensarse.
consejo: Busca que el 4º dedo y la cuerda al aire suenen exactamente a la misma altura (0 cents de diferencia).
Sol3[dn,mf] La3[up] Si3[dn] Do4[up] | Re4[dn,f4,sG] Re4[up,f0,sD] Re4[dn,f4,sG] Do4[up] |
Re4[dn,f0,sD] Mi4[up] Fa#4[dn] Sol4[up] | La4[dn,f4,sD] La4[up,f0,sA] La4[dn,f4,sD] Sol4[up] |
La4[dn,f0,sA] Si4[up] Do5[dn] Re5[up] | Mi5[dn,f4,sA] Mi5[up,f0,sE] Mi5[dn,f4,sA] Re5[up] |
Do5[dn] Si4[up] La4[dn,f4,sD] Sol4[up] | Fa#4[dn] Mi4[up] Re4[dn,f4,sG] Do4[up] |
Si3[dn] La3[up] Sol3:2[dn,-] |
`,
  'sol-escalones-4': `
título: Escalones de 4 notas (secuencias en 2 octavas)
compositor: Estudio ToNotes
fuente: Patrones melódicos progresivos en Sol mayor
sección: escala-sol
nivel: 2
enfoque: Digitación
tonalidad: Sol mayor
compás: 4/4
tempo: 82
rango_tempo: 68-108
arco: Détaché parejo (4 negras por grupo)
dinámica: mf
objetivo: Automatizar el movimiento secuencial de dedos subiendo y bajando en grupos de 4 notas consecutivas.
consejo: Cada compás sube un grado la escala; mantén el pulso constante especialmente en los cambios de cuerda.
consejo: Al bajar (compases 7–12), coloca el bloque de dedos antes de cruzar a la cuerda más grave.
Sol3[dn,mf] La3[up] Si3[dn] Do4[up] | La3[dn] Si3[up] Do4[dn] Re4[up] |
Si3[dn] Do4[up] Re4[dn] Mi4[up] | Do4[dn] Re4[up] Mi4[dn] Fa#4[up] |
Re4[dn] Mi4[up] Fa#4[dn] Sol4[up] | Mi4[dn] Fa#4[up] Sol4[dn] La4[up] |
Fa#4[dn] Sol4[up] La4[dn] Si4[up] | Sol4[dn] La4[up] Si4[dn] Do5[up] |
La4[dn] Si4[up] Do5[dn] Re5[up] | Si4[dn] Do5[up] Re5[dn] Mi5[up] |
Do5[dn] Re5[up] Mi5[dn] Fa#5[up] | Re5[dn] Mi5[up] Fa#5[dn] Sol5[up] |
Sol5[dn] Fa#5[up] Mi5[dn] Re5[up] | Fa#5[dn] Mi5[up] Re5[dn] Do5[up] |
Mi5[dn] Re5[up] Do5[dn] Si4[up] | Re5[dn] Do5[up] Si4[dn] La4[up] |
Do5[dn] Si4[up] La4[dn] Sol4[up] | Si4[dn] La4[up] Sol4[dn] Fa#4[up] |
La4[dn] Sol4[up] Fa#4[dn] Mi4[up] | Sol4[dn] Fa#4[up] Mi4[dn] Re4[up] |
Fa#4[dn] Mi4[up] Re4[dn] Do4[up] | Mi4[dn] Re4[up] Do4[dn] Si3[up] |
Re4[dn] Do4[up] Si3[dn] La3[up] | Do4[dn] Si3[up] La3[dn] Sol3[up] |
`,
  'sol-ligaduras-34': `
título: Fluidez en 3/4: ligaduras de 3 notas por arco
compositor: Estudio ToNotes
fuente: Estudio de legato en Sol mayor (3/4)
sección: escala-sol
nivel: 2
enfoque: Ritmo y arco
tonalidad: Sol mayor
compás: 3/4
tempo: 78
rango_tempo: 64-104
arco: Legato (3 negras por arco)
dinámica: mp
objetivo: Unir tres notas en un solo golpe de arco sin cortes ni golpes al cruzar de cuerda.
consejo: Haz que los cruces de cuerda dentro de la ligadura ocurran con un movimiento circular suave del brazo derecho.
consejo: Ahorra arco en la 1ª nota de cada compás para llegar con sonido pleno a la 3ª.
(Sol3[dn,mp] La3 Si3) | (Do4[up] Re4 Mi4) | (Fa#4[dn] Sol4 La4) | (Si4[up] Do5 Re5) |
(Mi5[dn] Fa#5 Sol5) | (La5[up] Sol5 Fa#5) | (Mi5[dn] Re5 Do5) | (Si4[up] La4 Sol4) |
(Fa#4[dn] Mi4 Re4) | (Do4[up] Si3 La3) | (Sol3[dn] Si3 Re4) | (Sol4[up] Si4 Re5) |
(Sol5[dn] Re5 Si4) | (Sol4[up] Re4 Si3) | (La3[dn] Si3 Do4) | Sol3:3[up,-] |
`,
  'sol-cuartas-y-quintas': `
título: Intervalos puros: cuartas y quintas en Sol mayor
compositor: Estudio ToNotes
fuente: Afinación de intervalos justos en 1ª posición
sección: escala-sol
nivel: 2
enfoque: Intervalos
tonalidad: Sol mayor
compás: 4/4
tempo: 74
rango_tempo: 60-96
arco: Détaché cantabile
dinámica: mf
objetivo: Afinar cuartas y quintas justas (los intervalos más resonantes del violín) a lo largo de la escala de Sol.
consejo: En una quinta justa entre cuerdas vecinas (ej. La3–Mi4 o Si3–Fa♯4), el mismo dedo pisa exactamente a la misma altura en ambas cuerdas.
consejo: Escucha la claridad sin batimientos cuando el intervalo está bien afinado.
Sol3[dn,mf] Do4[up] Sol3[dn] Re4[up] | La3[dn] Re4[up] La3[dn] Mi4[up] |
Si3[dn] Mi4[up] Si3[dn] Fa#4[up] | Do4[dn] Sol4[up] Re4:2[dn,-] |
Re4[up] Sol4[dn] Re4[up] La4[dn] | Mi4[up] La4[dn] Mi4[up] Si4[dn] |
Fa#4[up] Si4[dn] Sol4[up] Do5[dn] | Sol4[up] Re5[dn] La4:2[up,-] |
La4[dn] Re5[up] La4[dn] Mi5[up] | Si4[dn] Mi5[up] Si4[dn] Fa#5[up] |
Do5[dn] Sol5[up] Re5[dn] Sol5[up] | Re5[dn] Sol4[up] Sol3:2[dn,-] |
`,

  // ===================== ESCALA DE SOL · NIVEL 3 (6 estudios) =====================
  'sol-terceras': `
título: Terceras rotas en Sol mayor (independencia)
compositor: Estudio ToNotes
fuente: Estudio tipo Hrimaly / Ševčík en Sol mayor
sección: escala-sol
nivel: 3
enfoque: Intervalos
tonalidad: Sol mayor
compás: 4/4
tempo: 88
rango_tempo: 72-116
arco: Ligaduras de 2 notas en corcheas
dinámica: mf
objetivo: Entrenar la independencia de dedos y la afinación de terceras mayores y menores a lo largo de 2 octavas.
consejo: Deja puesto el dedo inferior mientras baja el superior cuando sea posible; evita levantar dedos demasiado alto.
consejo: Al bajar (compases 5–8), prepara ambos dedos de cada tercera antes de cambiar de cuerda.
(Sol3:0.5[dn,mf] Si3:0.5) (La3:0.5[up] Do4:0.5) (Si3:0.5[dn] Re4:0.5) (Do4:0.5[up] Mi4:0.5) |
(Re4:0.5[dn] Fa#4:0.5) (Mi4:0.5[up] Sol4:0.5) (Fa#4:0.5[dn] La4:0.5) (Sol4:0.5[up] Si4:0.5) |
(La4:0.5[dn] Do5:0.5) (Si4:0.5[up] Re5:0.5) (Do5:0.5[dn] Mi5:0.5) (Re5:0.5[up] Fa#5:0.5) |
(Mi5:0.5[dn] Sol5:0.5) (Fa#5:0.5[up] La5:0.5) Sol5:2[dn,-] |
(Sol5:0.5[up] Mi5:0.5) (Fa#5:0.5[dn] Re5:0.5) (Mi5:0.5[up] Do5:0.5) (Re5:0.5[dn] Si4:0.5) |
(Do5:0.5[up] La4:0.5) (Si4:0.5[dn] Sol4:0.5) (La4:0.5[up] Fa#4:0.5) (Sol4:0.5[dn] Mi4:0.5) |
(Fa#4:0.5[up] Re4:0.5) (Mi4:0.5[dn] Do4:0.5) (Re4:0.5[up] Si3:0.5) (Do4:0.5[dn] La3:0.5) |
(Si3:0.5[up] Sol3:0.5) (La3:0.5[dn] Si3:0.5) Sol3:2[up,-] |
`,
  'sol-cruces-cuerda': `
título: Cruces de cuerda y bariolage en Sol
compositor: Estudio ToNotes
fuente: Estudio de cambios de cuerda en 1ª posición
sección: escala-sol
nivel: 3
enfoque: Cruces de cuerda
tonalidad: Sol mayor
compás: 4/4
tempo: 92
rango_tempo: 74-120
arco: Détaché corto en el centro del arco
dinámica: mf
objetivo: Suavizar los cruces rápidos entre cuerdas vecinas (Sol–Re, Re–La, La–Mi) con economía de movimiento.
consejo: Mantén el codo derecho a una altura intermedia entre ambas cuerdas y pivota desde la muñeca y el antebrazo.
consejo: Arquea los dedos de la mano izquierda en forma de túnel para no apagar la cuerda al aire vecina.
Sol3:0.5[dn,mf] Re4:0.5[up] La3:0.5[dn] Re4:0.5[up] Si3:0.5[dn] Re4:0.5[up] Do4:0.5[dn] Re4:0.5[up] |
Re4:0.5[dn] La4:0.5[up] Mi4:0.5[dn] La4:0.5[up] Fa#4:0.5[dn] La4:0.5[up] Sol4:0.5[dn] La4:0.5[up] |
La4:0.5[dn] Mi5:0.5[up] Si4:0.5[dn] Mi5:0.5[up] Do5:0.5[dn] Mi5:0.5[up] Re5:0.5[dn] Mi5:0.5[up] |
Mi5:0.5[dn] Sol5:0.5[up] Fa#5:0.5[dn] Sol5:0.5[up] Mi5:0.5[dn] Fa#5:0.5[up] Sol5:1[dn,-] |
Re5:0.5[up] Mi5:0.5[dn] Do5:0.5[up] Mi5:0.5[dn] Si4:0.5[up] Mi5:0.5[dn] La4:0.5[up] Mi5:0.5[dn] |
Sol4:0.5[up] La4:0.5[dn] Fa#4:0.5[up] La4:0.5[dn] Mi4:0.5[up] La4:0.5[dn] Re4:0.5[up] La4:0.5[dn] |
Do4:0.5[up] Re4:0.5[dn] Si3:0.5[up] Re4:0.5[dn] La3:0.5[up] Re4:0.5[dn] Si3:0.5[up] La3:0.5[dn] |
Sol3:2[up,f] Sol4:2[dn,-] |
`,
  'sol-mayor-vs-menor': `
título: Contraste tonal: Sol mayor vs. Sol menor
compositor: Estudio ToNotes
fuente: Flexibilidad modal sobre tónica Sol
sección: escala-sol
nivel: 3
enfoque: Tonalidad
tonalidad: Sol mayor
compás: 4/4
tempo: 80
rango_tempo: 64-100
arco: Détaché expresivo (cambio de color)
dinámica: mf
objetivo: Distinguir auditiva y físicamente Sol mayor (Si, Mi, Fa♯) de su homónimo Sol menor natural (Si♭, Mi♭, Fa♮).
consejo: En los compases 3–6 (Sol menor) retrocede el 1er dedo para Si♭4 y Fa♮5 (1↓) y usa 1↓/4↓ para Mi♭5.
consejo: Fíjate en los becuadros (♮) y bemoles (♭) del pentagrama: solo afectan al compás donde aparecen.
Sol3[dn,mf] La3[up] Si3[dn] Do4[up] | Re4[dn] Mi4[up] Fa#4[dn] Sol4[up] |
Sol4[dn,mp] La4[up] Sib4[dn] Do5[up] | Re5[dn] Mib5[up] Fa5[dn] Sol5[up] |
Sol5[dn] Fa5[up] Mib5[dn] Re5[up] | Do5[dn] Sib4[up] La4[dn] Sol4[up] |
Sol4[dn,f] La4[up] Si4[dn] Do5[up] | Re5[dn] Mi5[up] Fa#5[dn] Sol5[up] |
Sol5[dn] Fa#5[up] Mi5[dn] Re5[up] | Do5[dn] Si4[up] La4[dn] Sol4[up] |
Fa#4[dn] Mi4[up] Re4[dn] Do4[up] | Si3[dn] La3[up] Sol3:2[dn,-] |
`,
  'sol-articulacion-68': `
título: Articulación en 6/8: legato, staccato y acentos
compositor: Estudio ToNotes
fuente: Estudio de carácter y golpes de arco en 6/8
sección: escala-sol
nivel: 3
enfoque: Ritmo y arco
tonalidad: Sol mayor
compás: 6/8
tempo: 132
rango_tempo: 108-180
arco: Grupos de 3 ligados + staccato ligero
dinámica: mf
objetivo: Controlar el pulso compuesto (6/8) contrastando grupos ligados suaves con ataques staccato y acentos claros.
consejo: Siente dos pulsos grandes por compás (tiempos 1 y 4), no seis golpes mecánicos.
consejo: Para las notas con punto (staccato), detén el arco limpiamente sobre la cuerda antes de la siguiente nota.
(Sol3[dn,mf] La3 Si3) Do4[.] Re4[.] Mi4[.] | (Fa#4[up] Sol4 La4) Si4[.] Do5[.] Re5[.] |
Mi5[dn,>] Fa#5[.] Sol5[.] Sol5:3[up,-] | (Sol5[dn] Fa#5 Mi5) Re5[.] Do5[.] Si4[.] |
(La4[up] Sol4 Fa#4) Mi4[.] Re4[.] Do4[.] | Si3[dn,>] La3[.] Si3[.] Sol3:3[up,-] |
Sol4[dn,>,f] Si4[.] Re5[.] Sol5[up,>] Re5[.] Si4[.] | Sol4[dn,>] Re4[.] Si3[.] Sol3:3[up,-] |
`,
  'sol-sextas-rotas': `
título: Sextas rotas y saltos amplios en Sol mayor
compositor: Estudio ToNotes
fuente: Estudio de saltos de cuerda en 1ª posición
sección: escala-sol
nivel: 3
enfoque: Cruces de cuerda
tonalidad: Sol mayor
compás: 4/4
tempo: 84
rango_tempo: 68-108
arco: Détaché limpio (salto entre cuerdas vecinas)
dinámica: mf
objetivo: Afinar sextas mayores y menores limpiando los saltos continuos entre pares de cuerdas en Sol mayor.
consejo: Mantén el codo derecho estable y cambia el plano del arco antes de pasar la crin para evitar rozar cuerdas intermedias.
consejo: Escucha la expresividad de la sexta: es uno de los intervalos más usados en melodías de violín.
Sol3[dn,mf] Mi4[up] La3[dn] Fa#4[up] | Si3[dn] Sol4[up] Do4[dn] La4[up] |
Re4[dn] Si4[up] Mi4[dn] Do5[up] | Fa#4[dn] Re5[up] Sol4[dn] Mi5[up] |
La4[dn] Fa#5[up] Si4[dn] Sol5[up] | Do5[dn] La5[up] Re5[dn] Si5[up] |
Si5[dn] Re5[up] La5[dn] Do5[up] | Sol5[dn] Si4[up] Fa#5[dn] La4[up] |
Mi5[dn] Sol4[up] Re5[dn] Fa#4[up] | Do5[dn] Mi4[up] Si4[dn] Re4[up] |
La4[dn] Do4[up] Sol4[dn] Si3[up] | Fa#4[dn] La3[up] Sol4[dn] Sol3[up] |
`,
  'sol-sincopas-puntillo': `
título: Ritmo con puntillo y síncopas en Sol mayor
compositor: Estudio ToNotes
fuente: Precisión rítmica y acentuación desplazada
sección: escala-sol
nivel: 3
enfoque: Ritmo y arco
tonalidad: Sol mayor
compás: 4/4
tempo: 86
rango_tempo: 70-112
arco: Martelé suave y síncopas marcadas
dinámica: mf
objetivo: Mantener el pulso firme tocando síncopas (corchea–negra–corchea) y ritmos punteados sobre la escala.
consejo: Subdivide mentalmente en corcheas constantes para no acortar la negra del medio en cada síncopa.
consejo: Usa el metrónomo y apoya sutilmente cada nota acentuada (>).
Sol3:0.5[dn,mf] La3[up,>] Si3:0.5[dn] Do4:1.5[up] Re4:0.5[dn] |
Mi4:0.5[up] Fa#4[dn,>] Sol4:0.5[up] La4:1.5[dn] Si4:0.5[up] |
Do5:0.5[dn] Re5[up,>] Mi5:0.5[dn] Fa#5:1.5[up] Sol5:0.5[dn] |
Sol5:1.5[up,-] Fa#5:0.5[dn] Mi5[up] Re5[dn] |
Do5:0.5[up] Si4[dn,>] La4:0.5[up] Sol4:1.5[dn] Fa#4:0.5[up] |
Mi4:0.5[dn] Re4[up,>] Do4:0.5[dn] Si3:1.5[up] La3:0.5[dn] |
Sol3:0.5[up] Si3[dn,>] Re4:0.5[up] Sol4:0.5[dn] Si4[up,>] Re5:0.5[dn] |
Sol5:1.5[up,f] Fa#5:0.5[dn] Sol5:2[up,-] |
`,

  // ===================== ESCALA DE SOL · NIVEL 4 (6 estudios) =====================
  'sol-velocidad-acelerador': `
título: Acelerador de velocidad: negras → corcheas → semicorcheas
compositor: Estudio ToNotes
fuente: Estudio progresivo de velocidad en Sol mayor
sección: escala-sol
nivel: 4
enfoque: Velocidad
tonalidad: Sol mayor
compás: 4/4
tempo: 88
rango_tempo: 72-128
arco: Détaché corto → grupos ligados de 4 semicorcheas
dinámica: mf
objetivo: Acelerar gradualmente dentro de una misma pasada manteniendo precisión de afinación y relajación en la mano.
consejo: Empieza a 72 BPM hasta lograr 100% limpio y sube de 8 en 8 BPM usando el metrónomo.
consejo: En las semicorcheas (compases 5–7), mantén los dedos a milímetros de la cuerda y usa muy poco arco.
Sol3[dn,mf] La3[up] Si3[dn] Do4[up] | Re4[dn] Mi4[up] Fa#4[dn] Sol4[up] |
Sol4:0.5[dn] La4:0.5[up] Si4:0.5[dn] Do5:0.5[up] Re5:0.5[dn] Mi5:0.5[up] Fa#5:0.5[dn] Sol5:0.5[up] |
Sol5:0.5[dn] Fa#5:0.5[up] Mi5:0.5[dn] Re5:0.5[up] Do5:0.5[dn] Si4:0.5[up] La4:0.5[dn] Sol4:0.5[up] |
(Sol3:0.25[dn,f] La3:0.25 Si3:0.25 Do4:0.25) (Re4:0.25[up] Mi4:0.25 Fa#4:0.25 Sol4:0.25) (La4:0.25[dn] Si4:0.25 Do5:0.25 Re5:0.25) (Mi5:0.25[up] Fa#5:0.25 Sol5:0.25 La5:0.25) |
(Sol5:0.25[dn] Fa#5:0.25 Mi5:0.25 Re5:0.25) (Do5:0.25[up] Si4:0.25 La4:0.25 Sol4:0.25) (Fa#4:0.25[dn] Mi4:0.25 Re4:0.25 Do4:0.25) (Si3:0.25[up] La3:0.25 Si3:0.25 Do4:0.25) |
(Re4:0.25[dn] Mi4:0.25 Fa#4:0.25 Sol4:0.25) (La4:0.25[up] Si4:0.25 Do5:0.25 Re5:0.25) (Mi5:0.25[dn] Fa#5:0.25 Sol5:0.25 Fa#5:0.25) (Sol5:0.5[up,>] Re5:0.5[.]) |
Si4:0.5[dn,.] Sol4:0.5[up,.] Re4:0.5[dn,.] Si3:0.5[up,.] Sol3:2[dn,f,-] |
`,
  'sol-moto-perpetuo': `
título: Moto perpetuo en Sol mayor (extensión hasta Si5)
compositor: Estudio ToNotes
fuente: Estudio de agilidad y resistencia en Sol mayor
sección: escala-sol
nivel: 4
enfoque: Velocidad
tonalidad: Sol mayor
compás: 4/4
tempo: 112
rango_tempo: 88-144
arco: Détaché rápido / sautillé ligero
dinámica: mf
objetivo: Mantener uniformidad rítmica, agilidad y afinación limpia en corcheas continuas hasta Si5 (4º dedo en Mi).
consejo: Trabaja en el punto de equilibrio del arco (justo por encima del centro) con muñeca flexible.
consejo: Apoya un ligero acento mental cada 4 corcheas para no correr ni perder la articulación en el registro agudo.
Sol3:0.5[dn,mf] La3:0.5 Si3:0.5 Do4:0.5 Re4:0.5 Mi4:0.5 Fa#4:0.5 Sol4:0.5 |
La4:0.5 Si4:0.5 Do5:0.5 Re5:0.5 Mi5:0.5 Fa#5:0.5 Sol5:0.5 La5:0.5 |
Si5:0.5[>] La5:0.5 Sol5:0.5 Fa#5:0.5 Sol5:0.5 Mi5:0.5 Fa#5:0.5 Re5:0.5 |
Mi5:0.5 Do5:0.5 Re5:0.5 Si4:0.5 Do5:0.5 La4:0.5 Si4:0.5 Sol4:0.5 |
La4:0.5[f] Si4:0.5 Do5:0.5 La4:0.5 Si4:0.5 Do5:0.5 Re5:0.5 Si4:0.5 |
Do5:0.5 Re5:0.5 Mi5:0.5 Do5:0.5 Re5:0.5 Mi5:0.5 Fa#5:0.5 Re5:0.5 |
Sol5:0.5[>] Fa#5:0.5 Mi5:0.5 Re5:0.5 Do5:0.5 Si4:0.5 La4:0.5 Sol4:0.5 |
Fa#4:0.5 Mi4:0.5 Re4:0.5 Do4:0.5 Si3:0.5 La3:0.5 Sol3:1[dn,>] |
`,
  'sol-schradieck-permutaciones': `
título: Permutaciones por cuerda (estilo Schradieck)
compositor: Estudio ToNotes
fuente: Destreza de mano izquierda en las 4 cuerdas
sección: escala-sol
nivel: 4
enfoque: Digitación
tonalidad: Sol mayor
compás: 4/4
tempo: 84
rango_tempo: 66-120
arco: Ligaduras de 4 semicorcheas por cuerda
dinámica: mf
objetivo: Desarrollar velocidad e igualdad entre los cuatro dedos (1-2-3-4) mediante permutaciones en cada cuerda.
consejo: Mantén los dedos arqueados como pequeños martillos; levanta solo lo indispensable y evita tensar la palma.
consejo: Siente el cambio de patrón del 2º dedo entre cuerda Re (2↑) y cuerda La (2↓).
(Sol3:0.25[dn,mf] La3:0.25 Si3:0.25 Do4:0.25) (Re4:0.25[up,f4,sG] Do4:0.25 Si3:0.25 La3:0.25) (Sol3:0.25[dn] Si3:0.25 La3:0.25 Do4:0.25) (Si3:0.25[up] Re4:0.25[f4,sG] Do4:0.25 La3:0.25) |
(Re4:0.25[dn] Mi4:0.25 Fa#4:0.25 Sol4:0.25) (La4:0.25[up,f4,sD] Sol4:0.25 Fa#4:0.25 Mi4:0.25) (Re4:0.25[dn] Fa#4:0.25 Mi4:0.25 Sol4:0.25) (Fa#4:0.25[up] La4:0.25[f4,sD] Sol4:0.25 Mi4:0.25) |
(La4:0.25[dn] Si4:0.25 Do5:0.25 Re5:0.25) (Mi5:0.25[up,f4,sA] Re5:0.25 Do5:0.25 Si4:0.25) (La4:0.25[dn] Do5:0.25 Si4:0.25 Re5:0.25) (Do5:0.25[up] Mi5:0.25[f4,sA] Re5:0.25 Si4:0.25) |
(Mi5:0.25[dn] Fa#5:0.25 Sol5:0.25 La5:0.25) (Si5:0.25[up] La5:0.25 Sol5:0.25 Fa#5:0.25) (Sol5:0.5[dn,>] Re5:0.5[.]) (Si4:0.5[up,.] Sol4:0.5[.]) |
(Sol4:0.25[dn,f] Fa#4:0.25 Mi4:0.25 Re4:0.25) (Do4:0.25[up] Si3:0.25 La3:0.25 Si3:0.25) Sol3:2[dn,-] |
`,
  'sol-arpegios-rapidos': `
título: Arpegios rápidos en Sol (I – vi – IV – V7 – I)
compositor: Estudio ToNotes
fuente: Secuencia armónica completa en velocidad
sección: escala-sol
nivel: 4
enfoque: Tonalidad
tonalidad: Sol mayor
compás: 4/4
tempo: 96
rango_tempo: 76-132
arco: Détaché ágil y ligaduras de 2
dinámica: mf
objetivo: Recorrer cinco acordes de la tonalidad de Sol mayor (Sol, Mi menor, Do, Re7, Sol) con cruces ágiles.
consejo: Reconoce de oído el paso por el relativo menor (Mi menor: Sol–Si–Mi) y la séptima de dominante (Do5 sobre Re7).
consejo: Anticipa siempre el cambio de plano del brazo derecho al subir de cuerda Sol hasta Mi.
Sol3:0.5[dn,mf] Si3:0.5 Re4:0.5 Sol4:0.5 Si4:0.5 Re5:0.5 Sol5:0.5 Re5:0.5 |
Si4:0.5 Sol4:0.5 Re4:0.5 Si3:0.5 Sol3:0.5 Si3:0.5 Mi4:0.5 Sol4:0.5 |
Si4:0.5[mp] Mi5:0.5 Sol5:0.5 Mi5:0.5 Si4:0.5 Sol4:0.5 Mi4:0.5 Si3:0.5 |
Sol3:0.5[mf] Do4:0.5 Mi4:0.5 Sol4:0.5 Do5:0.5 Mi5:0.5 Sol5:0.5 Mi5:0.5 |
Do5:0.5 Sol4:0.5 Mi4:0.5 Do4:0.5 La3:0.5 Re4:0.5 Fa#4:0.5 Do5:0.5 |
Re5:0.5[f] Fa#5:0.5 La5:0.5 Fa#5:0.5 Re5:0.5 Do5:0.5 La4:0.5 Fa#4:0.5 |
(Sol4:0.25[dn] Si4:0.25 Re5:0.25 Sol5:0.25) (Re5:0.25[up] Si4:0.25 Sol4:0.25 Re4:0.25) (Si3:0.5[dn,.] Re4:0.5[up,.]) Sol3:1[dn,>] |
`,
  'sol-trinos-preparados': `
título: Trinos y mordentes preparados en Sol mayor
compositor: Estudio ToNotes
fuente: Articulación rápida de dedos en Sol mayor
sección: escala-sol
nivel: 4
enfoque: Velocidad
tonalidad: Sol mayor
compás: 4/4
tempo: 80
rango_tempo: 64-112
arco: Legato fluido (4 notas por arco en semicorcheas)
dinámica: mf
objetivo: Entrenar la caída elástica y el rebote rápido de cada dedo (1–2, 2–3, 3–4) preparando trinos limpios.
consejo: Piensa más en levantar rápido el dedo que en golpearlo fuerte; la ligereza genera velocidad.
consejo: Respeta los semitonos de Sol mayor en cada trino: Si–Do y Fa♯–Sol son trinos de semitono, el resto de tono entero.
Sol3:0.5[dn,mf] La3:0.5 (Sol3:0.25[up] La3:0.25 Sol3:0.25 La3:0.25) Si3:0.5[dn] Do4:0.5 (Si3:0.25[up] Do4:0.25 Si3:0.25 Do4:0.25) |
Re4:0.5[dn] Mi4:0.5 (Re4:0.25[up] Mi4:0.25 Re4:0.25 Mi4:0.25) Fa#4:0.5[dn] Sol4:0.5 (Fa#4:0.25[up] Sol4:0.25 Fa#4:0.25 Sol4:0.25) |
La4:0.5[dn] Si4:0.5 (La4:0.25[up] Si4:0.25 La4:0.25 Si4:0.25) Do5:0.5[dn] Re5:0.5 (Do5:0.25[up] Re5:0.25 Do5:0.25 Re5:0.25) |
Mi5:0.5[dn] Fa#5:0.5 (Mi5:0.25[up] Fa#5:0.25 Mi5:0.25 Fa#5:0.25) Sol5:0.5[dn] La5:0.5 (Sol5:0.25[up] La5:0.25 Sol5:0.25 La5:0.25) |
(Si5:0.25[dn,f] La5:0.25 Sol5:0.25 Fa#5:0.25) (Sol5:0.25[up] Fa#5:0.25 Mi5:0.25 Re5:0.25) (Do5:0.25[dn] Si4:0.25 La4:0.25 Sol4:0.25) (Fa#4:0.25[up] Mi4:0.25 Re4:0.25 Do4:0.25) |
Si3:0.5[dn,.] La3:0.5[up,.] Sol3:1[dn,-] Sol4:2[up,-] |
`,
  'sol-concierto-integral': `
título: Estudio integral en Sol (escala + terceras + arpegio)
compositor: Estudio ToNotes
fuente: Rutina completa de concierto en 1ª posición
sección: escala-sol
nivel: 4
enfoque: Velocidad
tonalidad: Sol mayor
compás: 4/4
tempo: 100
rango_tempo: 80-136
arco: Combinado (legato, détaché rápido y staccato)
dinámica: f
objetivo: Combinar en una sola pieza corrida de 2 octavas, terceras rotas, bariolage y arpegio brillante en Sol mayor.
consejo: Cambia el carácter del arco en cada sección: amplio en la escala inicial, corto en las terceras y enérgico en la cadencia.
consejo: Ideal como calentamiento completo diario una vez dominados los niveles 1 a 3.
(Sol3:0.5[dn,f] La3:0.5 Si3:0.5 Do4:0.5) (Re4:0.5[up] Mi4:0.5 Fa#4:0.5 Sol4:0.5) |
(La4:0.5[dn] Si4:0.5 Do5:0.5 Re5:0.5) (Mi5:0.5[up] Fa#5:0.5 Sol5:0.5 La5:0.5) |
Si5:0.5[dn,>] La5:0.5 Sol5:0.5 Fa#5:0.5 Mi5:0.5 Re5:0.5 Do5:0.5 Si4:0.5 |
La4:0.5[up] Do5:0.5 Si4:0.5 Re5:0.5 Do5:0.5 Mi5:0.5 Re5:0.5 Fa#5:0.5 |
Sol5:0.5[dn,.] Mi5:0.5[.] Fa#5:0.5[.] Re5:0.5[.] Mi5:0.5[.] Do5:0.5[.] Re5:0.5[.] Si4:0.5[.] |
Do5:0.5[up,.] La4:0.5[.] Si4:0.5[.] Sol4:0.5[.] La4:0.5[.] Fa#4:0.5[.] Sol4:0.5[.] Re4:0.5[.] |
(Sol3:0.25[dn,f] Si3:0.25 Re4:0.25 Sol4:0.25) (Si4:0.25[up] Re5:0.25 Sol5:0.25 Re5:0.25) (Si4:0.25[dn] Sol4:0.25 Re4:0.25 Si3:0.25) Sol3:1[up,>] |
`,

  // ===================== REPERTORIO (8 piezas) =====================
  'minueto-sol': `
título: Minueto en Sol mayor (BWV Anh. 114)
compositor: C. Petzold (Cuaderno de A. M. Bach)
fuente: Dominio público · ideal para aplicar la escala de Sol
sección: repertorio
nivel: 2
enfoque: Tonalidad
tonalidad: Sol mayor
compás: 3/4
tempo: 108
rango_tempo: 88-124
arco: Détaché elegante + staccato suave
dinámica: mf
objetivo: Aplicar la escala de Sol mayor en una pieza clásica real combinando corcheas fluidas y negras picadas.
consejo: Marca suavemente el primer tiempo de cada compás de 3/4 y aligera las dos negras repetidas en Sol4.
Re5[dn,mf] Sol4:0.5[up] La4:0.5 Si4:0.5 Do5:0.5 | Re5[dn] Sol4[up,.] Sol4[dn,.] |
Mi5[up] Do5:0.5[dn] Re5:0.5 Mi5:0.5 Fa#5:0.5 | Sol5[up] Sol4[dn,.] Sol4[up,.] |
Do5[dn] Re5:0.5[up] Do5:0.5 Si4:0.5 La4:0.5 | Si4[dn] Do5:0.5[up] Si4:0.5 La4:0.5 Sol4:0.5 |
Fa#4[dn] Sol4:0.5[up] La4:0.5 Si4:0.5 Sol4:0.5 | La4:3[dn,-] |
Re5[up,mp] Sol4:0.5[dn] La4:0.5 Si4:0.5 Do5:0.5 | Re5[up] Sol4[dn,.] Sol4[up,.] |
Mi5[dn] Do5:0.5[up] Re5:0.5 Mi5:0.5 Fa#5:0.5 | Sol5[dn] Sol4[up,.] Sol4[dn,.] |
Do5[up] Re5:0.5[dn] Do5:0.5 Si4:0.5 La4:0.5 | Si4[up] Do5:0.5[dn] Si4:0.5 La4:0.5 Sol4:0.5 |
La4[up] Si4:0.5[dn] La4:0.5 Sol4:0.5 Fa#4:0.5 | Sol4:3[up,-] |
`,
  'amazing-grace': `
título: Amazing Grace (en Sol mayor)
compositor: Tradicional
fuente: Melodía tradicional (dominio público) · Sol mayor
sección: repertorio
nivel: 1
enfoque: Afinación
tonalidad: Sol mayor
compás: 3/4
tempo: 76
rango_tempo: 64-92
arco: Legato cantabile con arcos largos
dinámica: mp
objetivo: Desarrollar sonido expresivo, frases ligadas y afinación limpia sobre la escala pentatónica de Sol mayor.
consejo: Aprovecha los arcos largos en las blancas para cuidar la velocidad constante del arco y la estabilidad del tono.
Re4[up,mp] | Sol4:2[dn] (Si4:0.5[up] Sol4:0.5) | Si4:2[dn] La4[up] | Sol4:2[dn] Mi4[up] | Re4:2[dn] Re4[up] |
Sol4:2[dn] (Si4:0.5[up] Sol4:0.5) | Si4:2[dn] La4[up] | Re5:3[dn,-] | Re5:2[up] Si4[dn] |
Re5:1.5[up,mf] Si4:0.5 (Re5:0.5[dn] Si4:0.5) | Sol4:2[up] Re4[dn] | Mi4:1.5[up] Sol4:0.5 (Sol4:0.5[dn] Mi4:0.5) | Re4:2[up] Re4[dn] |
Sol4:2[up,mp] (Si4:0.5[dn] Sol4:0.5) | Si4:2[up] La4[dn] | Sol4:2[up,-] |
`,
  'auld-lang-syne': `
título: Auld Lang Syne (en Sol mayor)
compositor: Tradicional escocesa
fuente: Dominio público · Sol mayor
sección: repertorio
nivel: 2
enfoque: Ritmo y arco
tonalidad: Sol mayor
compás: 4/4
tempo: 88
rango_tempo: 72-104
arco: Détaché cantabile con puntillo
dinámica: mf
objetivo: Practicar el ritmo de negra con puntillo + corchea y saltos limpios en Sol mayor.
consejo: Mantén la corchea tras el puntillo ligera y conectada hacia la nota siguiente.
Re4[up,mf] | Sol4:1.5[dn] Sol4:0.5[up] Sol4[dn] Si4[up] | La4:1.5[dn] Sol4:0.5[up] La4[dn] Si4[up] |
Sol4:1.5[dn] Sol4:0.5[up] Si4[dn] Re5[up] | Mi5:3[dn,-] Mi5[up] |
Re5:1.5[dn] Si4:0.5[up] Si4[dn] Sol4[up] | La4:1.5[dn] Sol4:0.5[up] La4[dn] Si4[up] |
Sol4:1.5[dn] Mi4:0.5[up] Mi4[dn] Re4[up] | Sol4:3[dn,-] |
`,
  'canon-pachelbel': `
título: Canon en Re (tema principal)
compositor: J. Pachelbel
fuente: Dominio público · progresión gradual de velocidad
sección: repertorio
nivel: 3
enfoque: Velocidad
tonalidad: Re mayor
compás: 4/4
tempo: 72
rango_tempo: 60-88
arco: Legato amplio → détaché ligero en corcheas
dinámica: mp
objetivo: Pasar progresivamente de blancas a negras y corcheas manteniendo el mismo pulso sereno.
consejo: En los compases 9–11 usa arco corto y ligero en el centro para que las corcheas suenen cristalinas.
Fa#5:2[dn,mp] Mi5:2[up] | Re5:2[dn] Do#5:2[up] | Si4:2[dn] La4:2[up] | Si4:2[dn] Do#5:2[up] |
Re5[dn,mf] Do#5[up] Re5[dn] Fa#4[up] | La4[dn] Re5[up] Do#5[dn] La4[up] |
Si4[dn] Sol4[up] La4[dn] Fa#4[up] | Sol4[dn] Si4[up] La4[dn] Sol4[up] |
Fa#4:0.5[dn] Mi4:0.5 Fa#4:0.5 Re4:0.5 Mi4:0.5 Do#5:0.5 Re5:0.5 Mi5:0.5 |
Fa#5:0.5[up] Re5:0.5 Mi5:0.5 Do#5:0.5 Re5:0.5 Si4:0.5 Do#5:0.5 La4:0.5 |
Si4:0.5[dn] Sol4:0.5 La4:0.5 Fa#4:0.5 Sol4:0.5 Mi4:0.5 Fa#4:0.5 Re4:0.5 |
Re4:2[up,-] Re5:2[dn,-] |
`,
  twinkle: `
título: Twinkle, Twinkle, Little Star (tema)
compositor: Tradicional
fuente: Melodía tradicional (dominio público) · Suzuki libro 1, n.º 1
sección: repertorio
nivel: 1
enfoque: Afinación
tonalidad: La mayor
compás: 4/4
tempo: 100
rango_tempo: 80-116
arco: Détaché limpio
dinámica: mf
objetivo: Practicar cruces limpios entre cuerdas La y Mi con 2º dedo alto (Do♯5).
consejo: Coloca el 1er dedo (Fa♯5) sobre cuerda Mi antes de pasar el arco.
La4 La4 Mi5 Mi5 | Fa#5 Fa#5 Mi5:2 | Re5 Re5 Do#5 Do#5 | Si4 Si4 La4:2 |
Mi5 Mi5 Re5 Re5 | Do#5 Do#5 Si4:2 | Mi5 Mi5 Re5 Re5 | Do#5 Do#5 Si4:2 |
La4 La4 Mi5 Mi5 | Fa#5 Fa#5 Mi5:2 | Re5 Re5 Do#5 Do#5 | Si4 Si4 La4:2 |
`,
  'lightly-row': `
título: Lightly Row
compositor: Tradicional (canción popular alemana)
fuente: Melodía tradicional (dominio público) · Suzuki libro 1, n.º 2
sección: repertorio
nivel: 1
enfoque: Ritmo y arco
tonalidad: La mayor
compás: 4/4
tempo: 100
rango_tempo: 84-116
arco: Détaché con arcos largos en blancas
dinámica: mf
objetivo: Combinar saltos de tercera (Mi5–Do♯5, Re5–Si4) y buena distribución de arco en blancas y redondas.
consejo: Usa el doble de arco en las blancas que en las negras para mantener el sonido estable.
Mi5 Do#5 Do#5:2 | Re5 Si4 Si4:2 | La4 Si4 Do#5 Re5 | Mi5 Mi5 Mi5:2 |
Mi5 Do#5 Do#5:2 | Re5 Si4 Si4:2 | La4 Do#5 Mi5 Mi5 | Do#5:4 |
Si4 Si4 Si4 Si4 | Si4 Do#5 Re5:2 | Do#5 Do#5 Do#5 Do#5 | Do#5 Re5 Mi5:2 |
Mi5 Do#5 Do#5:2 | Re5 Si4 Si4:2 | La4 Do#5 Mi5 Mi5 | La4:4 |
`,
  'song-of-the-wind': `
título: Song of the Wind
compositor: Tradicional (canción popular alemana)
fuente: Melodía tradicional (dominio público) · Suzuki libro 1, n.º 3
sección: repertorio
nivel: 2
enfoque: Cruces de cuerda
tonalidad: La mayor
compás: 4/4
tempo: 100
rango_tempo: 88-120
arco: Détaché con recuperación de arco en silencios
dinámica: mf
objetivo: Coordinar cruces rápidos de cuerda (Fa♯5–Re5–La5–Fa♯5) y retomar el arco en los silencios.
consejo: Aprovecha los silencios de blanca para retomar el arco suavemente hacia el talón.
La4 Si4 Do#5 Re5 | Mi5 Mi5 Mi5:2 | Fa#5 Re5 La5 Fa#5 | Mi5:2 R:2 |
Fa#5 Re5 La5 Fa#5 | Mi5:2 R:2 | Re5 Re5 Re5 Re5 | Do#5 Do#5 Do#5 Do#5 |
Si4 Si4 Si4 Si4 | La4:2 R:2 |
`,
  'himno-alegria': `
título: Himno a la alegría
compositor: L. van Beethoven
fuente: Sinfonía n.º 9 (dominio público) · pieza de prueba
sección: repertorio
nivel: 2
enfoque: Ritmo y arco
tonalidad: Re mayor
compás: 4/4
tempo: 100
rango_tempo: 84-116
arco: Détaché cantabile
dinámica: mf
objetivo: Controlar el ritmo de negra con puntillo + corchea y el paso por cuerda Sol (La3).
consejo: En Re mayor el 2º dedo es alto en cuerda Re (Fa♯4) y bajo en cuerda La si subes a Do5.
Fa#4 Fa#4 Sol4 La4 | La4 Sol4 Fa#4 Mi4 | Re4 Re4 Mi4 Fa#4 | Fa#4:1.5 Mi4:0.5 Mi4:2 |
Fa#4 Fa#4 Sol4 La4 | La4 Sol4 Fa#4 Mi4 | Re4 Re4 Mi4 Fa#4 | Mi4:1.5 Re4:0.5 Re4:2 |
Mi4 Mi4 Fa#4 Re4 | Mi4 Fa#4:0.5 Sol4:0.5 Fa#4 Re4 | Mi4 Fa#4:0.5 Sol4:0.5 Fa#4 Mi4 | Re4 Mi4 La3:2 |
Fa#4 Fa#4 Sol4 La4 | La4 Sol4 Fa#4 Mi4 | Re4 Re4 Mi4 Fa#4 | Mi4:1.5 Re4:0.5 Re4:2 |
`,
};

/** Todas las piezas de la biblioteca, ya convertidas al modelo interno. */
export const LIBRARY = Object.entries(LIBRARY_TEXT).map(([id, text]) => parseScore(text, { id }));

/** Solo las partituras de la sección Escala de Sol. */
export const G_MAJOR_LIBRARY = LIBRARY.filter((s) => s.section === 'escala-sol');
