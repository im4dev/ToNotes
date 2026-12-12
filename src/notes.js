// Conversión frecuencia <-> nota musical (temperamento igual, A4 configurable).

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SOLFEGE_SHARP = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const SOLFEGE_FLAT = ['Do', 'Reb', 'Re', 'Mib', 'Mi', 'Fa', 'Solb', 'Sol', 'Lab', 'La', 'Sib', 'Si'];

export function freqToMidi(freq, a4 = 440) {
  return 69 + 12 * Math.log2(freq / a4);
}

export function midiToFreq(midi, a4 = 440) {
  return a4 * 2 ** ((midi - 69) / 12);
}

/**
 * Nota a partir de un número MIDI entero.
 * @returns {{midi:number, pitchClass:number, octave:number, name:string, label:string, solfege:string}}
 */
export function noteFromMidi(midi, { flats = false } = {}) {
  const pitchClass = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const name = (flats ? FLAT : SHARP)[pitchClass];
  const solfegeName = (flats ? SOLFEGE_FLAT : SOLFEGE_SHARP)[pitchClass];
  return {
    midi,
    pitchClass,
    octave,
    name,
    label: `${name}${octave}`,
    solfege: `${solfegeName}${octave}`,
  };
}

/**
 * Describe una frecuencia: nota más cercana + desviación en cents (-50..+50).
 */
export function describeFrequency(freq, { a4 = 440, flats = false } = {}) {
  const exact = freqToMidi(freq, a4);
  const midi = Math.round(exact);
  return {
    ...noteFromMidi(midi, { flats }),
    freq,
    cents: Math.round((exact - midi) * 1000) / 10,
  };
}
