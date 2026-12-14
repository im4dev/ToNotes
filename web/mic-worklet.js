// Corre en el hilo de audio: junta los bloques de 128 muestras del micrófono
// y los envía al hilo principal en trozos de CHUNK muestras (mono, Float32).

const CHUNK = 512; // ≈ 11 ms a 48 kHz: igual al salto de análisis del motor, sin espera extra

class MicCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(CHUNK);
    this.len = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    let i = 0;
    while (i < channel.length) {
      const n = Math.min(CHUNK - this.len, channel.length - i);
      this.buf.set(channel.subarray(i, i + n), this.len);
      this.len += n;
      i += n;
      if (this.len === CHUNK) {
        this.port.postMessage(this.buf, [this.buf.buffer]);
        this.buf = new Float32Array(CHUNK);
        this.len = 0;
      }
    }
    return true;
  }
}

registerProcessor('mic-capture', MicCapture);
