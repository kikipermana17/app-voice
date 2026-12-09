# AGENTS.md — elevenlabs-voice

App TTS lokal bergaya elevenlabs.io/app/home: block-editor multi-speaker
+ tag ekspresi ala ElevenLabs v3 + 94 voice Indonesia (Narration, eleven_v4)
di atas VoiceStudio backend. Untuk dipakai sendiri oleh pemilik repo (Manuel).

## Peta proyek

| Path | Isi | Aturan |
|---|---|---|
| `VoiceStudio/` | Mirror resmi github.com/VoiceStudio-Labs/VoiceStudio (AGPL-3.0) | **JANGAN dimodifikasi** — jalan apa adanya, update via git pull |
| `voice/` | 94 folder voice: `info.json` + `preview.mp3` | Read-only; sumber import profile |
| `voices-narration-v4.json` | Katalog 94 voice (voice_id, metadata, preview_url) | Read-only |
| `app/` | Frontend SPA (dibangun F2) | Semua UI baru di sini |
| `scripts/` | import_profiles.mjs, voice-map.json (dibangun F1) | — |
| `.opencode/skills/replica-*` | 11 skill clone-app (github.com/Jakeschincariol/replica-skill, MIT) | Read-only; dipanggil via `skill` tool |
| `.env` | `XI_API_KEY` (ElevenLabs) | Tidak pernah di-commit, tidak pernah di-log |
| `fetch_voices.mjs` | Enumerator voice (selesai) | Jangan dijalankan ulang tanpa diminta |

## Batas API (sumber kebenaran: kode VoiceStudio)

- Generate: `POST /v1/audio/speech` — body `{voice: <profile_id>, input,
  instruct, language: "id", speed, seed, response_format}`.
  `instruct` = arah penyerahan suara (engine VoxCPM2). Route `/elevenlabs`
  TIDAK meloloskan `instruct` — jangan dipakai untuk generate.
- Profile: `POST /profiles` (nama + audio referensi), `GET /elevenlabs/v1/voices`.
- Engine wajib: **VoxCPM2** — satu-satunya engine dengan dukungan bahasa
  Indonesia (`id`) + kontrol penyerahan per-request. OmniVoice = fallback
  tanpa emosi (hanya tag reaksi). IndexTTS2 = emosi tanpa Indonesia.
- Loopback tanpa auth. Semua panggilan dari app ke `localhost`.

## Fase & skill per fase (WAJIB load skill sebelum mengerjakan fase)

**F0 — Spike backend (gerbang keputusan)**
Skill: `executing-plans`, `source-driven-development` (verifikasi schema
endpoint langsung dari kode, bukan asumsi), `systematic-debugging` saat error.
Selesai jika: backend boot di Windows, VoxCPM2 terpasang, 2 profile beda
voice + 2 gaya beda (`instruct`) ter-render dalam satu audio, DAN hasilnya
sudah didengarkan Manuel. Kalau arah penyerahan tidak terdengar beda:
BERHENTI, lapor, jangan lanjut F1.

**F1 — Import 94 voice → profile**
Skill: `executing-plans`, `test-driven-development` (self-check assert:
94 profile dibuat, voice-map.json 1:1 dengan folder voice/, nama unik),
`replica-backend` (opsional — pola kontrak API).
Selesai jika: `GET /elevenlabs/v1/voices` mengembalikan 94 + `voice-map.json`
valid.

**F2 — Frontend app/home**
Skill: `replica-recon` (inventaris fitur elevenlabs.io/app/home — cross-check
hasil REA yang ada, jangan ulang kerja), `api-and-interface-design` (kontrak
app↔API didefinisikan dulu), `replica-design` (design system dark theme:
tokens, kontras), `frontend-ui-engineering` (block-editor, add speaker,
tag toolbar, voice selector dengan preview, player), `replica-build`
(eksekusi build), `browser-testing-with-devtools` (DOM + console error +
API nyata di browser), `replica-diff` (parity visual vs screenshot app asli).
Selesai jika: naskah 2 voice + 2 tag menghasilkan satu audio final,
diputar dan diunduh dari browser.

**F3 — Polish**
Skill: `replica-test` (bug hunt menyeluruh), `code-simplification`,
`code-review-and-quality` (sebelum klaim selesai), `performance-optimization`
hanya jika render lambat terukur.
Termasuk: jeda antar-block configurable, regenerasi segmen tunggal,
riwayat localStorage, seed reproducible.

**Setiap akhir fase:** `verification-before-completion` (bukti perintah
berjalan sebelum klaim selesai) + `git-workflow-and-versioning`
(satu commit per fase, pesan commit natural imperative pendek tanpa
prefix fase — contoh: "install VoxCPM2", "import 94 voice profiles",
"build block editor").

## Skill eksternal terpasang (`.opencode/skills/replica-*`)

Dipakai: `replica-recon`, `replica-design`, `replica-build`,
`replica-backend`, `replica-diff`, `replica-test`.
Tidak dipakai (non-goals): `replica-architect` (plan sudah fix),
`replica-entrepreneur`, `replica-brand`, `replica-launch`, `replica-deploy`
(pemakaian pribadi, bukan produk).
Semua MIT. Skill bersifat panduan metodologi — kalau isinya bentrok dengan
plan/invariant repo ini, plan/invariant MENANG.

## Invariant

- Naskah single-voice tanpa struktur khusus tetap harus jalan —
  backward compatible dengan naskah lama pemilik repo.
- Multi-voice via block-editor "Add Speaker" (voice selector per block),
  BUKAN parser `NAMA:` — keputusan final Manuel.
- Paste naskah multi-paragraf TIDAK di-split — tetap satu block/speaker;
  block baru hanya dari tombol "Add Speaker".
- Tag ekspresi = vocab bebas di `app/config/tags.js`, mapping
  `(tag → instruct, speed)` editable tanpa ubah kode lain.
- Voice model tidak pernah didownload dari cloud saat generate —
  100% lokal via VoxCPM2.
- Balas dalam bahasa yang dipakai Manuel (default: Indonesia).
- Label UI: English (meniru app asli).

## Yang tidak diminta (jangan dibangun)

Login, multi-user, database persisten, deployment/CI, i18n UI,
mobile layout khusus, branding/landing page (skill replica terkait
sengaja tidak dipetakan untuk itu).
