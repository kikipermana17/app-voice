// language: JavaScript, file: scripts/extend_reference.mjs, runtime: Node >= 20
// Give a cloned profile a LONG, transcript-exact reference clip.
//
// Why: import used the 6 s ElevenLabs preview as ref_audio, and the
// transcript came from auto-transcribing that clip — short reference +
// ASR errors make the clone drift from the picked voice. This script asks
// ElevenLabs to render a fixed ~25 s Indonesian passage in the SAME voice
// (voice_id from info.json), then PUTs it to the backend as the profile's
// new reference WITH the exact text we sent (PUT /profiles/{id}/audio
// stores ref_text verbatim, skipping the ASR). profile_id is unchanged,
// so app history keeps working.
//
// Usage:
//   node scripts/extend_reference.mjs "Zephlyn - Calm, Neutral and Measured"
// Env:
//   XI_API_KEY  (read from .env if unset)
//   VS_URL      backend base — default http://127.0.0.1:3900;
//               for the Colab backend use https://voice.mydevsite.my.id
//   VS_KEY      Bearer key (OMNIVOICE_API_KEY) — only needed for a
//               tunneled backend; loopback ignores it.
import { readFile, writeFile } from "node:fs/promises";

// ~49 words ≈ 25 s at a calm narration pace. Keep it UNDER 29 s: the
// backend caps references at 30 s and a capped clip loses its transcript.
const REF_TEXT =
  "Selamat datang kembali di studio kami. Malam ini angin bergerak pelan " +
  "di luar jendela, membawa aroma hujan yang baru reda. Saya akan " +
  "menempatkan setiap kata dengan hati-hati, seperti meletakkan batu " +
  "kecil di tepi sungai. Jaga napas, jaga jeda, biarkan kalimat mengalir " +
  "sampai selesai. Terima kasih sudah menemani malam ini.";

const ROOT = "D:/Coding/elevenlabs-voice";
const KEY = process.env.XI_API_KEY ||
  (await readFile(`${ROOT}/.env`, "utf8")).match(/XI_API_KEY=(.+)/)[1].trim();
const BASE = process.env.VS_URL || "http://127.0.0.1:3900";
const headers = { "xi-api-key": KEY };

// CBR 128 kbps mp3: duration from the byte size past the ID3v2 tag.
function mp3DurationS(buf) {
  const start = buf.length > 10 && buf.subarray(0, 3).toString() === "ID3"
    ? 10 + ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f)
    : 0;
  return ((buf.length - start) * 8) / 128000;
}

async function renderReference(voiceId) {
  for (const model of ["eleven_v4", "eleven_multilingual_v2"]) {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
      { method: "POST", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ text: REF_TEXT, model_id: model }) });
    if (res.ok) return { buf: Buffer.from(await res.arrayBuffer()), model };
    console.log(`  ${model}: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
  }
  throw new Error("ElevenLabs render failed for both models");
}

const voiceMap = JSON.parse(await readFile(`${ROOT}/scripts/voice-map.json`, "utf8"));
const byFolder = new Map(voiceMap.map((m) => [m.folder, m.profile_id]));

for (const folder of process.argv.slice(2)) {
  console.log(`\n== ${folder}`);
  const refPath = `${ROOT}/voice/${folder}/reference.mp3`;
  let buf = null;
  try { buf = await readFile(refPath); console.log("  cached reference.mp3 — skipping the ElevenLabs render"); } catch {}
  if (!buf) {
    const info = JSON.parse(await readFile(`${ROOT}/voice/${folder}/info.json`, "utf8"));
    const out = await renderReference(info.voice_id);
    buf = out.buf;
    console.log(`  rendered with ${out.model}`);
  }
  const dur = mp3DurationS(buf);
  await writeFile(refPath, buf); // cache the paid render before any guard can discard it
  console.log(`  ${(dur).toFixed(1)} s, ${buf.length} bytes`);
  if (dur < 8 || dur > 29.5) throw new Error(`unexpected duration ${dur.toFixed(1)} s — replace skipped`);

  const form = new FormData();
  form.append("ref_audio", new File([buf], "reference.mp3", { type: "audio/mpeg" }));
  form.append("ref_text", REF_TEXT);
  const profileId = byFolder.get(folder);
  if (!profileId) throw new Error(`no profile_id for ${folder} in voice-map.json`);
  const putHeaders = process.env.VS_KEY ? { Authorization: `Bearer ${process.env.VS_KEY}` } : {};
  const res = await fetch(`${BASE}/profiles/${profileId}/audio`, { method: "PUT", body: form, headers: putHeaders });
  const body = await res.text();
  if (!res.ok) throw new Error(`PUT profile audio: ${res.status} ${body.slice(0, 300)}`);
  console.log(`  profile ${profileId} updated (ref + exact transcript)`);
}

console.log("\ndone. Generate from the app with these voices and compare against the preview.");
