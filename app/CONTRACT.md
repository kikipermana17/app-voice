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

Request JSON:

```json
{
  "model": "voxcpm2",
  "voice": "<profile_id>",
  "input": "<teks segmen tanpa tag>",
  "instruct": "<arah penyerahan, opsional>",
  "language": "id",
  "speed": 1.0,
  "response_format": "wav"
}
```

Response:
- 200 → body = bytes WAV (PCM 16-bit, mono, sample rate konsisten per engine)
- 4xx/5xx → JSON `{"error": {"message": string}}`

Aturan pemakaian (dari reversal VoiceStudio + spike F0):
- `instruct` HANYA lewat route ini — route `/elevenlabs` tidak meloloskannya.
- Satu worker di pool CPU: app WAJIB generate **sequential** (satu segmen
  selesai sebelum segmen berikut dikirim). Parallel = 503 pool saturation.
- Durasi realistis per segmen: menit (CPU lokal). Browser fetch tidak punya
  timeout default — biarkan menggantung sampai server menjawab.
- Speed efektif per segmen = TAGS speed × global speed slider? TIDAK —
  speed per segmen diambil dari mapping tag; tanpa tag = speed slider global.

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
| `app/wav.js` | `concatWav(buffers[])` → `ArrayBuffer`; assert header sama (channels/rate/bits), gagal jelas kalau beda |
| `app/render.js` | blocks → segments → sequential generate → concat → `Blob` final; progress callback `(done, total, currentLabel)` |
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
