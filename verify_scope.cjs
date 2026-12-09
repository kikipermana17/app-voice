// language: JavaScript (CommonJS), runtime: Node.js
// Verifies the scoped 94 voices all have info.json + preview.mp3 on disk.
const { readdirSync, statSync, existsSync } = require("fs");
const path = require("path");
const j = require("./voices-narration-v4.json");
const dir = path.join(process.cwd(), "voice");
const folders = new Set(readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name));
let withPrev = 0, withInfo = 0, totalBytes = 0;
const missing = [];
for (const v of j.voices) {
  let n = (v.name || v.voice_id).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/[. ]+$/, "").trim();
  if (n.length > 100) n = n.slice(0, 100);
  if (!n) n = v.voice_id;
  const candidates = folders.has(n) ? [n] : [...folders].filter(f => f.startsWith(n));
  const folder = candidates[0];
  if (!folder) { missing.push({ name: v.name, reason: "no folder" }); continue; }
  const p = path.join(dir, folder);
  const hasInfo = existsSync(path.join(p, "info.json"));
  const hasPrev = existsSync(path.join(p, "preview.mp3"));
  if (hasInfo) withInfo++;
  if (hasPrev) { withPrev++; totalBytes += statSync(path.join(p, "preview.mp3")).size; }
  if (!hasInfo || !hasPrev) missing.push({ name: v.name, hasInfo, hasPrev });
}
console.log("scoped:", j.voices.length, "| info.json:", withInfo, "| preview.mp3:", withPrev,
  "| preview size:", (totalBytes / 1024 / 1024).toFixed(1), "MB");
console.log("missing:", JSON.stringify(missing.slice(0, 10)));
