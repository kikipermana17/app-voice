# Recon — elevenlabs.io/app/home (Text to Speech workspace)

Sumber: Screenrove product exploration (Okt 2026, 2880×1800, akun signed-in),
dokumentasi + blog resmi ElevenLabs (audio tags v3/v4), Stanford AI Learning Hub
(Okt 2026). Scope clone dikunci AGENTS.md: block-editor multi-speaker + tag
ekspresi + voice selector + player, dark theme, label English. Bukan produk —
pemakaian pribadi, non-goals sudah dikecualikan.

## S01 Text to Speech (core — satu-satunya screen yang dibangun di F2)

Route: / (app root). Purpose: naskah → audio.

Layout asli (3 kolom, 2880px):
- **Sidebar kiri 256px** — nav (Home, Voices, Studio, Flows, Chat, Assets) +
  Pinned tools + Invite card + ElevenCreative switcher.
  Clone: sidebar tipis dengan identitas app + nav minimal (non-goal: tools lain).
- **Center** — voice chip aktif (avatar gradient + nama) di atas editor,
  placeholder "Type your text with audio tags like [laughs]…", "+ Add speaker",
  prompt pills. Footer: char count + Auto-tag + tombol hitam "Generate speech"
  (pill). Audio tag di teks ditampilkan berwarna (orange di asli).
- **Panel kanan 480px** — tabs Settings/History. Settings: Voice row, Model row,
  Stability/Similarity sliders, Language, Audio effects, Output format.
  History: search + filter chips (Voice/Model/Date/Source) + rows (kalimat +
  voice + waktu relatif).
  Clone F2: panel Settings (Voice row → buka voice picker, Speed slider,
  Language fixed "id", jeda antar-block). History = F3 (localStorage).

States asli yang dicatat: empty (prompt pills), typed (footer muncul),
generating, generated (takes cards + bottom player), second-voice added
(multi-speaker). Clone: empty, typed, generating, done, error.

## S02 Voice picker (modal 1220px, over blurred page)

Trigger: klik Voice row / voice chip. Asli: left rail (Language select,
Categories chips, Gender/Age/Quality collapsible), right (Explore/My voices/
Recents tabs, search, sort, "Best Voices" rows: gradient avatar + verified
tick + flag + language + user count). Klik row → preview play + row shaded +
"Use" button + preview bar docked bottom (progress ring, 0:00/0:09, download).

Clone: modal dengan search + filter (gender, use_case/descriptive dari katalog
voices-narration-v4.json) + 94 rows (avatar gradient dari nama, name, gender,
descriptive, use_case) + preview via preview.mp3 lokal (voice/<folder>/) +
"Use". Preview bar bawah modal.

## S03 Bottom player (full-width, muncul setelah generate)

Asli: teks + "Generation 1" kiri; rewind 10 / play / forward 10 tengah di atas
scrubber 0:00–0:03; share/download/collapse kanan. Handle hitam tipis saat
collapsed. Clone: play/pause, scrubber, time, download WAV, collapse.

## Flows

F01 Generate single voice — ketik/paste (auto-split per paragraf kosong) →
Generate → player muncul → play → download. Backward compatible: satu block
tanpa struktur = jalan.
F02 Multi-speaker — Add speaker → block kedua dengan voice lain → Generate →
audio final gabungan.
F03 Ekspresi — tag inline `[whispering]` dsb. → parser split segmen → generate
per segmen dengan instruct/speed dari mapping → concat satu audio.
F04 Pilih voice — buka picker → search/filter → preview → Use.

## Komponen

VoiceChip (avatar gradient + nama, di editor per block), TagToolbar (insert
tag di kursor), Editor block (textarea + voice chip + tag highlight),
AddSpeaker button, GenerateButton (pill hitam), VoicePickerModal, VoiceRow,
PreviewBar, BottomPlayer, SettingsPanel (Speed slider, gap antar block),
Toast/error.

## Data model (infer, confidence: high — cross-check kontrak API VoiceStudio)

Block: id, speaker_profile_id, text (tag inline).
Tag: vocab bebas di app/config/tags.js → {instruct: string, speed: float}.
Render: block → regex split `[tag]` → segmen {text, instruct?, speed?} →
POST /v1/audio/speech per segmen (voice=profile_id, language="id",
response_format="wav") → concat WAV PCM → satu audio final.
Katalog voice: voices-narration-v4.json (94, name=folder, gender, descriptive,
use_case) + scripts/voice-map.json (profile_id) + voice/<folder>/preview.mp3.

## Yang tidak di-clone (skip)

Semua tool lain (Studio, Flows, Chat, Assets, Music, Dubbing, Avatar, dll),
login/multi-user, credits/subscription, Auto-tag, model selector multi-model
(VoxCPM2 fix), Stability/Similarity (tidak ada padanan VoxCPM2), takes/
Regenerate multi-take (F3: regenerasi segmen), history (F3), share, team
features, mobile layout, i18n UI.

## Sizing

1 screen utama + 2 overlay (voice picker, player) + pipeline render
frontend↔backend. S–M. Bagian tersulit: parser tag + concat WAV di browser +
render multi-segmen berurutan (CPU lokal lambat — 1 segmen bisa menit).
