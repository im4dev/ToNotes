// Captura del micrófono compartida por las páginas: entrega audio crudo (Float32, mono) en trozos.

/**
 * Abre el micrófono y llama a onSamples(Float32Array) con cada trozo (~11 ms).
 * @returns {Promise<{ sampleRate: number, close(): void }>}
 */
export async function openMic(onSamples) {
  if (!window.isSecureContext) throw Object.assign(new Error('insecure'), { name: 'InsecureContext' });
  const stream = await navigator.mediaDevices.getUserMedia({
    // Sin procesamiento: la supresión de ruido y el control de ganancia deforman el tono.
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const ctx = new AudioContext();
  try {
    await ctx.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    ctx.close();
    throw err;
  }
  const node = new AudioWorkletNode(ctx, 'mic-capture');
  node.port.onmessage = (e) => onSamples(e.data);
  ctx.createMediaStreamSource(stream).connect(node);
  return {
    sampleRate: ctx.sampleRate,
    close() {
      node.port.onmessage = null;
      stream.getTracks().forEach((t) => t.stop());
      ctx.close();
    },
  };
}

/** Mensaje entendible para el usuario a partir del error de openMic. */
export function micErrorMessage(err) {
  switch (err?.name) {
    case 'InsecureContext': return 'El micrófono solo funciona en https:// o en localhost.';
    case 'NotAllowedError': return 'Permiso de micrófono denegado. Actívalo en la barra de direcciones y vuelve a intentar.';
    case 'NotFoundError': return 'No se encontró ningún micrófono.';
    default: return `No se pudo iniciar el audio: ${err?.message ?? err}`;
  }
}

/** WAV PCM 16 bits mono a partir de trozos Float32. */
export function encodeWav(chunks, length, sampleRate) {
  const buf = new ArrayBuffer(44 + length * 2);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, length * 2, true);
  let o = 44;
  for (const c of chunks) for (let i = 0; i < c.length; i++, o += 2) {
    const x = Math.max(-1, Math.min(1, c[i]));
    v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}
