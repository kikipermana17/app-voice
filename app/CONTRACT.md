# Kontrak app ↔ API — F2

Fix sebelum implementasi. Sumber kebenaran: kode VoiceStudio 0.5.10 (tidak
dimodifikasi) + AGENTS.md.

## Stack

- `app/` — SPA vanilla ES modules. Tanpa build step, tanpa dependency npm.
- Serve: `node app/serve.mjs` → `http://localhost:3930`, root = repo root
  (sehingga `/app/`, `/voice/<folder>/preview.mp3`, `/scripts/voice-map.json`,
  `/voices-narration-v4.json` semuanya reachable).
- Backend wajib boot dengan
  `OMNIVOICE_ALLOWED_ORIGINS=http://localhost:3930,http://127.0.0.1:3930`
  (allow-list resmi VoiceStudio — `core/csrf.py allowed_origin_values()`).

## Backend contract (fixed)

### POST http://127.0.0.1:3900/v1/audio/speech

Request JSON (VoxCPM2 / OmniVoice):

```json
{
  "model": "voxcpm2",
  "voice": "<profile_id>",
  "input": "<teks segmen tanpa tag>",
  "instruct": "<arah penyerahan, opsional>",
  "language": "id",
  "speed": 1.0,
  "guidance_scale": 2.5,
  "num_step": 20,
  "response_format": "mp3"
}
```

Request JSON (IndexTTS2 — beda: tanpa `language` [id tidak didukung,
engine deteksi sendiri], tanpa `guidance_scale`/`num_step` [ditolak 400],
emosi lewat `description` [→ emo_text], bukan `instruct` [diabaikan]):

```json
{
  "model": "indextts2",
  "voice": "<profile_id>",
  "input": "<teks segmen tanpa tag>",
  "description": "<arah emosi, opsional>",
  "speed": 1.0,
  "seed": 42,
  "response_format": "mp3"
}
```

Kebijakan per engine hidup di `app/config/engines.js` — satu-satunya
tempat yang perlu disentuh saat menambah engine.

Response:
- 200 → body = bytes MP3 (MPEG-1 Layer III, mono, 48 kHz, 128 kbps CBR —
  encode oleh ffmpeg lame di backend; rate mengikuti rate engine, bukan
  44.1 kHz seperti ElevenLabs)
- 4xx/5xx → JSON `{"error": {"message": string}}`

Aturan pemakaian (dari reversal VoiceStudio + spike F0):
- `instruct` HANYA lewat route ini — route `/elevenlabs` tidak meloloskannya.
- Satu worker di pool CPU: app WAJIB generate **sequential** (satu segmen
  selesai sebelum segmen berikut dikirim). Parallel = 503 pool saturation.
- Durasi realistis per segmen: detik-an di GPU Colab, menit di CPU lokal.
  Browser fetch tidak punya timeout default — biarkan menggantung sampai
  server menjawab.
- Speed efektif per segmen = TAGS speed × global speed slider? TIDAK —
  speed per segmen diambil dari mapping tag; tanpa tag = speed slider global.
- MP3 adalah frame stream: concat final = sambung byte segmen + frame
  silence MPEG valid (`app/js/mp3.js`) untuk jeda antar-block. Tanpa
  encoder di browser.

### Voice settings (mapping ElevenLabs → VoxCPM2)

Panel Settings punya slider Stability dan Similarity (0–100, default 50) —
label ala ElevenLabs, di belakang map ke knob asli VoxCPM2 di
`render.js deriveKnobs()`:

| Slider | Rentang | Map ke |
|---|---|---|
| Stability | 0–100 | `guidance_scale` 1.0–4.0 (default 50 → 2.5) |
| Similarity | 0–100 | `num_step` 8–32 (default 50 → 20) |

Nilai slider masuk job key (cache): geser slider = semua segmen dirender
ulang.

### Static data (serve dari repo root)

| File | Bentuk |
|---|---|
| `/scripts/voice-map.json` | `[{folder, name, profile_id}]` × 94 — name == folder == name katalog |
| `/voices-narration-v4.json` | `{count, voices: [{name, gender, descriptive, use_case, description, preview_url, ...}]}` × 94 |
| `/voice/<folder>/preview.mp3` | audio preview untuk voice picker |

Join key: `voice-map[i].name === catalog.voices[j].name`.

## Config — app/config/tags.js

```js
export const TAGS = {
  whispering: { instruct: "Whispered, hushed, intimate delivery, very soft and breathy voice.", speed: 0.9 },
  // vocab bebas — tambah baris tanpa ubah kode lain
};
```

- Key = nama tag tanpa bracket, lowercase.
- Regex parser dibangun dinamis dari `Object.keys(TAGS)` → `[whispering]` di
  teks di-recognize; tag tak dikenal dibiarkan sebagai teks biasa (tidak
  dihapus, tidak di-generate).
- Mapping `(tag → instruct, speed)` satu-satunya tempat ekspresi didefinisikan.

## Modul internal (boundaries)

| Modul | Tanggung jawab |
|---|---|
| `app/config/tags.js` | vocab + mapping (editable, tanpa kode lain berubah) |
| `app/api.js` | `generateSegment(seg, voiceId)` → `ArrayBuffer`; throw `ApiError{status, message}`; sequential oleh pemanggil |
| `app/tags.js` | `parseSegments(text)` → `[{text, tag?, instruct?, speed?}]`; regex dari tags.js |
| `app/mp3.js` | `silenceMp3(ms)` → frame MPEG silence; concat = byte-level (Blob parts) |
| `app/render.js` | blocks → segments → sequential generate → concat MP3 → `Blob` final (audio/mpeg); progress callback `(done, total, currentLabel)` |
| `app/state.js` | blocks + speaker + speed global; persist localStorage (F3) |
| `app/ui/*.js` | render DOM; tidak memanggil api/render langsung — lewat state + events |

## Behaviour (invariant)

1. Naskah single-voice tanpa struktur → jalan (backward compatible).
2. Paste multi-paragraf TIDAK di-split — seluruh teks masuk satu block;
   block baru hanya muncul lewat "Add Speaker".
3. Multi-voice via block-editor "Add Speaker" — BUKAN parser `NAMA:`.
4. Tag inline diparse per block → segmen → generate sequential → satu WAV
   final (concat) → diputar + diunduh dari browser.
5. Segmen gagal → error jelas (segmen ke-n, pesan backend) + retry segmen itu
   saja; segmen sukses tidak di-render ulang.
6. UI label English; bahasa generate selalu "id".
