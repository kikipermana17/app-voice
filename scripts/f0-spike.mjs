// language: JavaScript, file: scripts/f0-spike.mjs, runtime: Node >= 20 (global fetch/FormData/File)
// F0 spike: create 2 voice profiles from ElevenLabs previews, generate 2
// Indonesian segments with different instruct via VoxCPM2, save WAVs to listen.
// Generate uses node:http (no default headers timeout): first call loads the
// VoxCPM2 model and can exceed undici's 5-minute fetch limit.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const BASE = process.env.VS_URL || "http://127.0.0.1:3900";
const HOST = "127.0.0.1";
const PORT = 3900;
const ROOT = "D:/Coding/elevenlabs-voice";
const OUT_DIR = path.join(ROOT, "outputs/f0");

const SPEAKERS = [
  { name: "Mizan", folder: "Mizan - Deep, Soothing and Calm" },
  { name: "Garaudi", folder: "Garaudi - Warm, Calm and Clear" },
];

const SEGMENTS = [
  {
    speaker: "Mizan",
    instruct: null,
    text: "Detik pintu lift kaca terbuka di puncak Menara Siaran, cahaya matahari pagi langsung menyilaukan mata kami.",
    file: "seg1_mizan_neutral.wav",
  },
  {
    speaker: "Garaudi",
    instruct: "Whispered, hushed, intimate delivery, very soft and breathy voice, tense suspense.",
    text: "Ternyata mesin Wali Kota bukan cuma menyedot suara, melainkan menahan sesuatu yang tertidur di bawah kota ini.",
    file: "seg2_garaudi_whisper.wav",
  },
];

async function createProfile(speaker) {
  const existing = await fetch(`${BASE}/profiles`).then((r) => r.json());
  const found = (existing.profiles || existing || []).find(
    (p) => p.name === speaker.name || p.display_name === speaker.name,
  );
  if (found) {
    console.log(`profile ${speaker.name} exists -> id=${found.id}`);
    return found.id;
  }
  const previewPath = path.join(ROOT, "voice", speaker.folder, "preview.mp3");
  const audio = await readFile(previewPath);
  const form = new FormData();
  form.append("name", speaker.name);
  form.append("kind", "clone");
  form.append("language", "id");
  form.append("engine", "voxcpm2");
  form.append("ref_audio", new File([audio], "preview.mp3", { type: "audio/mpeg" }));
  const res = await fetch(`${BASE}/profiles`, { method: "POST", body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`createProfile ${speaker.name}: ${res.status} ${JSON.stringify(body)}`);
  console.log(`profile ${speaker.name} -> id=${body.id}`);
  return body.id;
}

function postJSON(httpPath, payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const req = http.request(
      {
        host: HOST,
        port: PORT,
        path: httpPath,
        method: "POST",
        headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const buf = Buffer.concat(chunks);
          if (res.statusCode !== 200) {
            reject(new Error(`${httpPath}: ${res.statusCode} ${buf.toString("utf8").slice(0, 300)}`));
          } else {
            resolve(buf);
          }
        });
      },
    );
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

async function generateSegment(seg, profileId) {
  const out = path.join(OUT_DIR, seg.file);
  try {
    const stat = await (await import("node:fs")).promises.stat(out);
    if (stat.size > 44) {
      console.log(`segment ${seg.file} exists (${stat.size} bytes) -> skip`);
      return;
    }
  } catch {}
  const payload = {
    model: "voxcpm2",
    voice: profileId,
    input: seg.text,
    language: "id",
    speed: 1.0,
    response_format: "wav",
  };
  if (seg.instruct) payload.instruct = seg.instruct;
  console.log(`generating ${seg.file} (may take minutes on first model load)...`);
  const buf = await postJSON("/v1/audio/speech", payload);
  await writeFile(out, buf);
  console.log(`segment ${seg.file} -> ${buf.length} bytes (instruct=${seg.instruct ? "whisper" : "none"})`);
}

await mkdir(OUT_DIR, { recursive: true });
const ids = {};
for (const s of SPEAKERS) ids[s.name] = await createProfile(s);
for (const seg of SEGMENTS) await generateSegment(seg, ids[seg.speaker]);
console.log("F0 spike done. Listen to outputs/f0/*.wav");
