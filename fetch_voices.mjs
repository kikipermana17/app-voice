// language: JavaScript (ESM), runtime: Node.js >= 20, target: ElevenLabs shared-voices API
// Enumerates ALL Indonesian (language=id) voices from the voice library and saves
// each voice as voice/<name>/<preview.mp3 + info.json>, plus a catalog voices.json.
// Resume-safe: existing preview.mp3 folders are skipped. Run: node fetch_voices.mjs
import { mkdir, writeFile, readFile, access } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { constants as FS } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const VOICE_DIR = path.join(ROOT, "voice");
const CATALOG = path.join(ROOT, "voices.json");
const FILTERED_CATALOG = path.join(ROOT, "voices-narration-v4.json");
const API = "https://api.elevenlabs.io/v1/shared-voices";
const LANG = "id";
const PAGE_SIZE = 100;
const DOWNLOAD_CONCURRENCY = 6;
// requested scope: Indonesian, ALL accents, use_case "narrative_story" (UI label "Narration"),
// verified to speak Indonesian specifically on model eleven_v4 (server ignores these
// filters, so filter locally; verified entry is the ground truth, not voice.language
// which is only the voice's primary language)
const WANT_USE_CASE = "narrative_story";
const WANT_MODEL = "eleven_v4";
const matchesScope = (v) =>
  v.use_case === WANT_USE_CASE &&
  (v.verified_languages || []).some(l => l.language === LANG && l.model_id === WANT_MODEL);

function readKey() {
  if (process.env.XI_API_KEY) return process.env.XI_API_KEY.trim();
  try {
    const env = readFileSync(path.join(ROOT, ".env"), "utf8");
    const m = env.match(/^XI_API_KEY\s*=\s*(.+)$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch {}
  console.error("XI_API_KEY not found: put it in .env (XI_API_KEY=...) or export it.");
  process.exit(1);
}

function sanitizeName(name, voiceId) {
  let n = (name || voiceId).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/[. ]+$/, "").trim();
  if (n.length > 100) n = n.slice(0, 100);
  if (!n) n = voiceId;
  return n;
}

async function fetchJSON(url, key, tries = 5) {
  for (let i = 1; ; i++) {
    const r = await fetch(url, { headers: { "xi-api-key": key, accept: "application/json" } });
    if (r.status === 429 || r.status >= 500) {
      if (i === tries) throw new Error(`HTTP ${r.status} after ${tries} tries: ${url}`);
      const delay = r.headers.get("retry-after") ? Number(r.headers.get("retry-after")) * 1000 : 2000 * i;
      await sleep(delay);
      continue;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 300)} @ ${url}`);
    return r.json();
  }
}
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

async function downloadBinary(url, dest, key, tries = 4) {
  for (let i = 1; ; i++) {
    const r = await fetch(url, { headers: { "xi-api-key": key } });
    if (r.status === 429 || r.status >= 500) {
      if (i === tries) throw new Error(`HTTP ${r.status} downloading ${url}`);
      await sleep(2000 * i);
      continue;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status} downloading ${url}`);
    const buf = Buffer.from(await r.arrayBuffer());
    await writeFile(dest, buf);
    return buf.length;
  }
}

// --- Phase 1: enumerate every page (API pages via ?page=N, has_more until done) ---
async function enumerateVoices(key) {
  const all = [];
  const seen = new Set();
  for (let page = 1; ; page++) {
    const j = await fetchJSON(`${API}?page_size=${PAGE_SIZE}&language=${LANG}&sort=trending&page=${page}`, key);
    let fresh = 0;
    for (const v of j.voices) {
      if (!seen.has(v.voice_id)) { seen.add(v.voice_id); all.push(v); fresh++; }
    }
    console.log(`page ${page}: +${fresh} new (${all.length}/${j.total_count}), has_more ${j.has_more}`);
    await writeFile(CATALOG, JSON.stringify({ language: LANG, total_count: j.total_count, collected: all.length, voices: all }));
    if (!j.has_more || !j.voices.length) break;
  }
  return all;
}

// --- Phase 2: write folders + download previews ---
async function persistVoices(voices, key) {
  await mkdir(VOICE_DIR, { recursive: true });
  const usedNames = new Map();
  const jobs = [];
  for (const v of voices) {
    let folder = sanitizeName(v.name, v.voice_id);
    if (usedNames.has(folder)) {
      const n = usedNames.get(folder) + 1;
      usedNames.set(folder, n);
      folder = `${folder} (${n})`;
    } else usedNames.set(folder, 1);
    const dir = path.join(VOICE_DIR, folder);
    const infoPath = path.join(dir, "info.json");
    const prevPath = path.join(dir, "preview.mp3");
    let haveInfo = false, havePrev = false;
    try { await access(infoPath, FS.F_OK); haveInfo = true; } catch {}
    try { await access(prevPath, FS.F_OK); havePrev = true; } catch {}
    if (!haveInfo) {
      await mkdir(dir, { recursive: true });
      await writeFile(infoPath, JSON.stringify(v, null, 2));
    }
    if (!havePrev && v.preview_url) jobs.push({ dir, url: v.preview_url, dest: prevPath, name: v.name });
  }
  console.log(`${voices.length} voices -> ${jobs.length} previews to download`);
  let done = 0, failed = 0;
  const failures = [];
  const worker = async () => {
    while (jobs.length) {
      const job = jobs.shift();
      try {
        const bytes = await downloadBinary(job.url, job.dest, key);
        done++;
        if (done % 50 === 0) console.log(`preview ${done}/${done + jobs.length}: ${job.name} (${(bytes / 1024).toFixed(0)} KB)`);
      } catch (e) {
        failed++;
        failures.push({ name: job.name, error: String(e.message) });
      }
    }
  };
  await Promise.all(Array.from({ length: DOWNLOAD_CONCURRENCY }, worker));
  console.log(`done: ${done} downloaded, ${failed} failed, ${voices.length} total`);
  if (failures.length) await writeFile(path.join(ROOT, "fetch_failures.json"), JSON.stringify(failures, null, 2));
}

const key = readKey();
const t0 = Date.now();
let voices;
try { voices = JSON.parse(await readFile(CATALOG, "utf8")).voices; console.log(`loaded catalog: ${voices.length} voices`); }
catch { voices = await enumerateVoices(key); }
const scoped = voices.filter(matchesScope);
console.log(`scope ${WANT_USE_CASE} + ${WANT_MODEL} + lang=${LANG}: ${scoped.length} of ${voices.length}`);
await writeFile(FILTERED_CATALOG, JSON.stringify({ language: LANG, use_case: WANT_USE_CASE, model: WANT_MODEL, count: scoped.length, voices: scoped }, null, 2));
await persistVoices(scoped, key);
console.log(`total ${( (Date.now() - t0) / 60000).toFixed(1)} min`);
