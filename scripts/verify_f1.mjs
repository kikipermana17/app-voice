// language: JavaScript, file: scripts/verify_f1.mjs, runtime: Node >= 20
// F1 self-check (TDD): assert the 94-voice import is complete and consistent.
// Verifies: voice-map.json 1:1 with voice/ folders, unique names, every
// profile_id resolves to a live backend voice with a matching name.
// Exit code 0 = all asserts pass; any failure prints the failing assert.
import { readdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const ROOT = "D:/Coding/elevenlabs-voice";
const BASE = process.env.VS_URL || "http://127.0.0.1:3900";

const dirs = (await readdir(`${ROOT}/voice`, { withFileTypes: true }))
  .filter((d) => d.isDirectory())
  .map((d) => d.name);
assert.equal(dirs.length, 94, `expected 94 voice folders, got ${dirs.length}`);

const catalog = JSON.parse(await readFile(`${ROOT}/voices-narration-v4.json`, "utf8")).voices;
assert.equal(catalog.length, 94, `expected 94 catalog voices, got ${catalog.length}`);
const catalogNames = catalog.map((v) => v.name);
assert.equal(new Set(catalogNames).size, 94, "catalog names not unique");

const map = JSON.parse(await readFile(`${ROOT}/scripts/voice-map.json`, "utf8"));
assert.equal(Array.isArray(map), true, "voice-map.json is not an array");
assert.equal(map.length, 94, `expected 94 voice-map entries, got ${map.length}`);

const mapFolders = map.map((e) => e.folder);
assert.equal(new Set(mapFolders).size, 94, "voice-map folders not unique");
assert.equal(new Set(map.map((e) => e.name)).size, 94, "voice-map names not unique");
for (const d of dirs) {
  assert.ok(mapFolders.includes(d), `folder "${d}" missing from voice-map.json`);
}

const voices = (await fetch(`${BASE}/elevenlabs/v1/voices`).then((r) => r.json())).voices;
const byId = new Map(voices.map((v) => [v.voice_id, v]));
const importedNames = new Set(map.map((e) => e.name));
assert.equal(
  new Set(voices.filter((v) => importedNames.has(v.name)).map((v) => v.name)).size,
  94,
  "backend has duplicate names among imported voices",
);
for (const e of map) {
  const v = byId.get(e.profile_id);
  assert.ok(v, `profile_id ${e.profile_id} (${e.name}) not found in backend voices`);
  assert.equal(v.name, e.name, `backend voice ${e.profile_id} name "${v.name}" != map "${e.name}"`);
}

console.log(`F1 verify OK: 94 folders -> 94 profiles, map 1:1, all ids live in backend`);
