# Test plan — F3

Flows dari replica/recon.md. Eksekusi: chrome-devtools click-through (app
dependency-free, no Playwright), logika murni via `node app/js/selftest.mjs`.
Render CPU lambat — kasus yang butuh generate nyata dibatasi; pipeline render
sudah terbukti di F2 (3 segmen, WAV valid). Hasil per kasus: PASS / SKIP+alasan.

## F01 Generate single voice

- F01-H1 ketik pendek → Generate → player → download — PASS (F2 live)
- F01-E1 naskah kosong → pesan jelas — PASS ("Nothing to generate — the script is empty.")
- F01-E2 double-click Generate — PASS (tombol disabled selama render)
- F01-E3 refresh mid-render — SKIP (behavior: render hilang, no corrupted state; by design, riwayat hanya menyimpan hasil selesai)
- F01-E4 teks sangat panjang — SKIP (char count logic sama dengan pendek; 4096 limit backend jauh)
- F01-E5 tag di akhir tanpa teks — PASS (parser drop, selftest + F2 render: segmen kosong tidak dikirim)

## F02 Multi-speaker

- F02-H1 add speaker → voice beda → audio gabungan — PASS (F2 live, 2 voice 1 WAV)
- F02-E1 hapus sampai 1 block → remove hilang — PASS
- F02-E2 block kosong saat generate — PASS (parser drop block kosong)
- F02-E3 dua block voice sama — PASS by construction (tidak ada constraint)

## F03 Ekspresi

- F03-H1 tag insert → render beda — PASS (F2 live: neutral vs whispering vs tense terdengar beda — konfirmasi Manuel)
- F03-E1 tag tak dikenal — PASS (literal, tidak di-highlight, tidak diparse)
- F03-E2 tag-only — PASS ("Nothing to generate")
- F03-E3 tag berurutan `[tense][urgent] teks` — PASS (selftest: tag terakhir sebelum teks aktif)
- F03-E4 edit setelah tag — PASS (highlight overlay sinkron via input event)

## F04 Pilih voice

- F04-H1 search → filter → preview → Use — PASS (94 rows, garaudi → 1, preview.mp3 200, voice terpasang)
- F04-E1 Esc close → fokus kembali chip — PASS
- F04-E2 klik backdrop → close tanpa apply — PASS
- F04-E3 search tidak ketemu — PASS ("No voices match these filters.")

## F05 Player

- F05-H1 play/pause, seek, ±10s, collapse, download — PASS (F2 live + collapse toggle)
- F05-E1 seek sebelum metadata — PASS (guard `audio.duration` di scrub handler)

## F06 Riwayat (F3 baru)

- F06-H1 generate selesai → entry — PASS (round-trip: save → list; meta tanpa blob, audio di store terpisah)
- F06-H2 refresh → bertahan + restore — PASS (restore penuh: blocks, speed, gap, seed, player + judul)
- F06-E1 IndexedDB rusak — SKIP (catch path ada: "History unavailable"; tidak di-inject kerusakan buatan)
- F06-H3 delete entry + empty state — PASS

## F07 Regenerasi segmen tunggal (F3 baru)

- F07-H1 edit satu block → hanya segmen itu render — PASS via job-key semantics: selftest (edit satu block → hanya key itu berubah, key block lain identik) + browser `renderAll` cache-path (3 job pre-filled → 1 ms, semua "(cached)", concat benar 55,244 bytes)
- F07-E1 retry segmen gagal → segmen sukses tidak render ulang — SKIP live (tidak ada segmen gagal; semantics sama dengan F07-H1: hasil sukses tetap di results Map)

## Seed reproducible (F3 baru)

- F08-H1 seed dikirim per request + UI — PASS (backend SpeechRequest.seed Optional[int] diverifikasi dari kode; seed input di Settings; seed masuk job key — selftest)

