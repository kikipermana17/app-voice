// language: JavaScript (ESM), runtime: Node.js >= 20
// Removes voice/<name>/ folders that do NOT match the scope:
// Indonesian + use_case narrative_story (UI "Narration") + model eleven_v4.
// Match is decided from each folder's own info.json (authoritative voice data).
import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

const VOICE_DIR = path.join(process.cwd(), "voice");
const WANT_USE_CASE = "narrative_story";
const WANT_MODEL = "eleven_v4";
const LANG = "id";

const entries = await readdir(VOICE_DIR, { withFileTypes: true });
let kept = 0, removed = 0, noInfo = 0;
for (const e of entries) {
  if (!e.isDirectory()) continue;
  const dir = path.join(VOICE_DIR, e.name);
  let v = null;
  try { v = JSON.parse(await readFile(path.join(dir, "info.json"), "utf8")); } catch { noInfo++; }
  const match = v &&
    v.use_case === WANT_USE_CASE &&
    (v.verified_languages || []).some(l => l.language === LANG && l.model_id === WANT_MODEL);
  if (match) kept++;
  else { await rm(dir, { recursive: true, force: true }); removed++; }
}
console.log(`kept: ${kept}, removed: ${removed}, no-info.json: ${noInfo}`);
