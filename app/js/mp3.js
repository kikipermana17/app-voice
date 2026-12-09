// language: JavaScript, file: app/js/mp3.js
// MP3 assembly for backend-encoded segments. The backend (ffmpeg lame)
// emits MPEG-1 Layer III mono 48 kHz 128 kbps CBR, and MP3 is a frame
// stream, so byte-level concatenation of segments plays as one file —
// CBR keeps browser duration estimates accurate. Gaps between blocks use
// hand-built digital-silence frames, the exact bytes encoders emit for
// silence: a valid frame header, a zeroed mono side info (main_data_begin
// 0, part2_3_length 0), and zeroed main data. Decoders output zeros.

const FRAME_MS = 1152 / 48; // one MPEG-1 L3 frame @ 48 kHz = 24 ms
const FRAME_BYTES = (144 * 128000) / 48000; // 384-byte CBR frame

export function silenceMp3(ms) {
  if (!(ms > 0)) return new Uint8Array(0);
  const frames = Math.max(1, Math.round(ms / FRAME_MS));
  const frame = new Uint8Array(FRAME_BYTES);
  // sync | MPEG1 Layer3 no-CRC | 128 kbps + 48 kHz | mono
  frame.set([0xff, 0xfb, 0x90, 0x00]);
  const out = new Uint8Array(frames * FRAME_BYTES);
  for (let i = 0; i < frames; i++) out.set(frame, i * FRAME_BYTES);
  return out;
}
