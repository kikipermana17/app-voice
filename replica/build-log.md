# Build log — F2

## Stack

Vanilla ES modules, no build step, no npm dependency. `node app/serve.mjs`
serves repo root at http://localhost:3930 (static only). Backend VoiceStudio
(untouched mirror) at http://127.0.0.1:3900, booted with
`OMNIVOICE_ALLOWED_ORIGINS=http://localhost:3930,http://127.0.0.1:3930`
(official allow-list, `core/csrf.py`) and `OMNIVOICE_CPU_GENERATE_TIMEOUT_S=7200`.

## Files

- `app/index.html` — shell: sidebar / center / settings panel + player + picker modal
- `app/serve.mjs` — static server (root = repo root so previews + JSON reachable)
- `app/config/tags.js` — 16-tag vocab, (instruct, speed) mapping, only place expressions live
- `app/js/tags.js` — parser: regex built from TAGS keys, unknown brackets stay literal
- `app/js/wav.js` — PCM WAV concat + silence between blocks, format mismatch throws
- `app/js/api.js` — POST /v1/audio/speech (instruct), ApiError, backend health
- `app/js/render.js` — blocks → segment jobs → sequential generate → concat; results cache keyed per job so retry only re-renders failed segments
- `app/js/state.js` — blocks/voices/speed/gap
- `app/js/editor.js` — block UI, tag insert at caret, highlight overlay, paste auto-split
- `app/js/picker.js` — modal: search + filter chips, 94 rows, preview.mp3 playback, Use
- `app/js/player.js` — bottom player: play/pause, scrub, ±10s, download WAV, collapse
- `app/js/main.js` — bootstrap + generate flow + retry
- `app/js/selftest.mjs` — node self-check: parser + WAV concat (green)

## Bugs found in browser testing (fixed)

1. Nested BUTTON in BUTTON (voice row + preview button) — invalid HTML, click tools
   and AT refused the row. Row is now div role=option tabindex=0 with Enter/Space.
2. `openPicker` null-ed the `onPick` callback every open, so picking a voice closed
   the modal without applying it. Removed the reset.
3. favicon.ico 404 → serve.mjs answers 204.
4. textarea without name attr → Chrome issue noise. Added name="script".

## Verified in browser (chrome-devtools)

- Console clean (post-fix), all resources 200
- Default block renders with voice 1 (Adis), 16 tag pills, backend status Connected
- Tag insert at caret ✓, tag highlight overlay 2 spans ✓
- Add speaker → second block auto-picks next unused voice ✓, remove block ✓
- Voice picker: 94 rows, search filter (garaudi → 1 row), filter chips
  (female/male/use_case), preview.mp3 200 + plays, Use applies voice to block ✓
- Paste multi-paragraph → auto-split: para 1 inserted at caret, para 2 new block
  with same voice ✓
- Generate: preflight OPTIONS 200 (CORS allow-list), POST /v1/audio/speech
  in-flight, progress "Rendering 0/3 — Adis — neutral", button disabled ✓

Render pipeline result (3 segments: Adis neutral, Adis [whispering], Garaudi
[tense] + 300 ms gap): **DONE**. "Done — 3 segments rendered." after ~14 min
on CPU. Final WAV verified from the browser blob: RIFF/WAVE, PCM 16-bit mono
48 kHz, 324,648 bytes, 3.38 s — playback ran to the end, download link live
(blob → speech.wav). Player shows title, scrubber, ±10s, collapse.

Not yet exercised live: retry-after-failed-segment path (results cache logic
is in render.js but no segment failed during the run), collapsed player state.

## F3 (polish)

Features:
- History — IndexedDB `voice-app` v2, stores `meta` + `audio` (separate, so
  listing never reads blobs), cap 20 oldest-out, History tab in the panel,
  restore (blocks + speed + gap + seed + player + title), delete per row.
- Regenerate-single-segment — job keys now FNV-1a hash the full request
  (voice + input + instruct + speed + seed); "Regenerate speech" re-renders
  only changed segments, cached ones report "(cached)" instantly.
- Seed — Settings number input (default 42), sent in the request body
  (backend SpeechRequest.seed), part of the job key.

Simplification: escapeHtml/fmtTime deduped to util.js, single cache lookup in
render loop, paste-split inline, restoreBlocks via the id counter.

Testing: replica/test-plan.md all PASS (a few SKIP with reasons),
replica/bugs.md — 5 bugs found and fixed (BUG-01/02 from F2 session, 05
id-collision, 03 history blob reads, 04 console noise). Selftest extended
with job-key cases. Console clean, zero messages.

Verified live render NOT repeated this phase (CPU throttled to ~48 s/it →
~2 h/segment); cache path + job-key semantics verified without network:
renderAll with pre-filled results → 3 jobs cached → 1 ms, correct concat
(55,244 bytes), restore round-trip in the browser.

