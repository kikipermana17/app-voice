// language: JavaScript, file: app/js/wav.js
// Concatenate WAV (PCM) buffers into one file. All inputs must share the same
// channels / sample rate / bit depth — the backend engine guarantees this for
// a single render; a mismatch throws loudly instead of producing garbage.
export function concatWav(buffers) {
  if (buffers.length === 0) throw new Error("concatWav: no buffers");
  const parts = buffers.map(readWav);
  const fmt = parts[0].fmt;
  for (const p of parts.slice(1)) {
    for (const key of Object.keys(fmt)) {
      if (p.fmt[key] !== fmt[key]) {
        throw new Error(
          `concatWav: format mismatch (${key}: ${p.fmt[key]} vs ${fmt[key]}) — ` +
          "segments came back with different audio formats",
        );
      }
    }
  }
  const dataLen = parts.reduce((n, p) => n + p.data.length, 0);
  const out = new Uint8Array(44 + dataLen);
  writeHeader(out, fmt, dataLen);
  let off = 44;
  for (const p of parts) {
    out.set(p.data, off);
    off += p.data.length;
  }
  return out.buffer;
}

// A silent PCM chunk of `ms` milliseconds matching `fmt`.
export function makeSilence(fmt, ms) {
  const bytesPerSample = fmt.bitsPerSample / 8;
  const frames = Math.round((fmt.sampleRate * ms) / 1000);
  const data = new Uint8Array(frames * fmt.channels * bytesPerSample); // zeros = silence
  const out = new Uint8Array(44 + data.length);
  writeHeader(out, fmt, data.length);
  out.set(data, 44);
  return out.buffer;
}

// The fmt of a WAV buffer (for building matching silence between blocks).
export function wavInfo(buf) {
  return readWav(buf).fmt;
}

function readWav(buf) {
  const v = new DataView(buf);
  if (v.getUint32(0, false) !== 0x52494646 /* "RIFF" */) throw new Error("concatWav: not a RIFF/WAV file");
  let off = 12; // past RIFF size + "WAVE"
  let fmt = null;
  let data = null;
  while (off + 8 <= v.byteLength) {
    const id = v.getUint32(off, false);
    const size = v.getUint32(off + 4, true);
    const body = off + 8;
    if (id === 0x666d7420 /* "fmt " */) {
      fmt = {
        format: v.getUint16(body, true),
        channels: v.getUint16(body + 2, true),
        sampleRate: v.getUint32(body + 4, true),
        bitsPerSample: v.getUint16(body + 14, true),
      };
    } else if (id === 0x64617461 /* "data" */) {
      data = new Uint8Array(buf, body, size);
    }
    off = body + size + (size % 2); // chunks are word-aligned
  }
  if (!fmt || !data) throw new Error("concatWav: missing fmt or data chunk");
  return { fmt, data };
}

function writeHeader(out, fmt, dataLen) {
  const v = new DataView(out.buffer);
  const byteRate = fmt.sampleRate * fmt.channels * (fmt.bitsPerSample / 8);
  const blockAlign = fmt.channels * (fmt.bitsPerSample / 8);
  v.setUint32(0, 0x52494646, false);            // "RIFF"
  v.setUint32(4, 36 + dataLen, true);           // RIFF size
  v.setUint32(8, 0x57415645, false);            // "WAVE"
  v.setUint32(12, 0x666d7420, false);           // "fmt "
  v.setUint32(16, 16, true);                    // PCM chunk size
  v.setUint16(20, 1, true);                     // PCM
  v.setUint16(22, fmt.channels, true);
  v.setUint32(24, fmt.sampleRate, true);
  v.setUint32(28, byteRate, true);
  v.setUint16(32, blockAlign, true);
  v.setUint16(34, fmt.bitsPerSample, true);
  v.setUint32(36, 0x64617461, false);           // "data"
  v.setUint32(40, dataLen, true);
}
