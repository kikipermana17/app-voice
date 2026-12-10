// language: JavaScript, file: scripts/make_ref_cell.mjs, runtime: Node >= 20
// Emit a ready-to-paste Colab cell that PUTs cached reference.mp3 files to
// the backend over loopback. Needed because PUT /profiles/{id}/audio is
// admin-surface: loopback-only by client IP (require_loopback), which the
// Cloudflare tunnel can never satisfy — the request must originate inside
// the VM. The cell embeds the audio as base64, looks profile ids up by
// name, and sends ref_text verbatim (no ASR).
//
// Usage: node scripts/make_ref_cell.mjs "Folder Name" [...]
// Output: ref-cell.py in the opencode temp folder (NOT committed — it
// contains ElevenLabs-rendered audio, which must not live in the public
// repo). Paste the whole file into one new cell in the RUNNING notebook.
import { readFile, writeFile } from "node:fs/promises";

const ROOT = "D:/Coding/elevenlabs-voice";
const OUT = "C:/Users/Minato Technology/AppData/Local/Temp/opencode/ref-cell.py";

// Keep in sync with scripts/extend_reference.mjs REF_TEXT.
const REF_TEXT =
  "Selamat datang kembali di studio kami. Malam ini angin bergerak pelan " +
  "di luar jendela, membawa aroma hujan yang baru reda. Saya akan " +
  "menempatkan setiap kata dengan hati-hati, seperti meletakkan batu " +
  "kecil di tepi sungai. Jaga napas, jaga jeda, biarkan kalimat mengalir " +
  "sampai selesai. Terima kasih sudah menemani malam ini.";

const folders = process.argv.slice(2);
if (!folders.length) throw new Error("pass at least one voice folder name");

const entries = [];
for (const folder of folders) {
  const mp3 = await readFile(`${ROOT}/voice/${folder}/reference.mp3`);
  entries.push(`  ${JSON.stringify(folder)}: ${JSON.stringify(mp3.toString("base64"))},`);
}

const cell = `# Apply long exact-transcript voice references (paste into the RUNNING
# Colab notebook, then run this one cell). PUT /profiles/{id}/audio is
# loopback-only, so this must run inside the VM, not through the tunnel.
import base64, requests

BASE = 'http://127.0.0.1:3900'
REF_TEXT = ${JSON.stringify(REF_TEXT)}
REFS = {
${entries.join("\n")}
}

profiles = {p['name']: p['id'] for p in requests.get(f'{BASE}/profiles', timeout=15).json()}  # plain list
for folder, b64 in REFS.items():
    pid = profiles.get(folder)
    if not pid:
        print(f'SKIP {folder}: no profile with that name'); continue
    r = requests.put(f'{BASE}/profiles/{pid}/audio',
                     files={'ref_audio': ('reference.mp3', base64.b64decode(b64), 'audio/mpeg')},
                     data={'ref_text': REF_TEXT}, timeout=120)
    print(folder, '->', r.status_code, '' if r.ok else r.text[:200])
print('done — regenerate from the app and compare against the preview.')
`;

await writeFile(OUT, cell);
console.log(`cell written: ${OUT} (${(cell.length / 1024).toFixed(0)} KB)`);
console.log("open it, select all, copy, paste into ONE new cell in the running Colab notebook, run.");
