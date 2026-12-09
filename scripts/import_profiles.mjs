// language: JavaScript, file: scripts/import_profiles.mjs, runtime: Node >= 20 (global fetch/FormData/File)
// F1: import the 94 ElevenLabs Indonesian voices into VoiceStudio as VoxCPM2
// clone profiles (POST /profiles, multipart) and write scripts/voice-map.json
// mapping folder <-> profile_id. Idempotent: existing profiles are reused by
// name, so a failed run resumes where it stopped.
import { readFile, writeFile, readdir } from "node:fs/promises";
import path from "node:path";

const ROOT = "D:/Coding/elevenlabs-voice";
const BASE = process.env.VS_URL || "http://127.0.0.1:3900";

const dirs = (await readdir(`${ROOT}/voice`, { withFileTypes: true }))
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

async function listProfiles() {
  const res = await fetch(`${BASE}/profiles`);
  if (!res.ok) throw new Error(`GET /profiles: ${res.status}`);
  const body = await res.json();
  return body.profiles || body || [];
}

async function createProfile(folder) {
  const audio = await readFile(path.join(ROOT, "voice", folder, "preview.mp3"));
  const form = new FormData();
  form.append("name", folder);
  form.append("kind", "clone");
  form.append("language", "id");
  form.append("engine", "voxcpm2");
  form.append("ref_audio", new File([audio], "preview.mp3", { type: "audio/mpeg" }));
  const res = await fetch(`${BASE}/profiles`, { method: "POST", body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`createProfile ${folder}: ${res.status} ${JSON.stringify(body)}`);
  return body.id;
}

const existing = new Map((await listProfiles()).map((p) => [p.name, p.id]));
const map = [];
let created = 0;
for (const folder of dirs) {
  let id = existing.get(folder);
  if (!id) {
    id = await createProfile(folder);
    created++;
    console.log(`created ${folder} -> ${id}`);
  }
  map.push({ folder, name: folder, profile_id: id });
  if (map.length % 10 === 0) console.log(`progress ${map.length}/${dirs.length}`);
}

await writeFile(path.join(ROOT, "scripts/voice-map.json"), JSON.stringify(map, null, 2) + "\n");
console.log(`import done: ${map.length} mapped (${created} created, ${map.length - created} reused)`);
