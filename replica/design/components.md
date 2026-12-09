# Component specs — app dark (S01–S03)

Semua komponen pakai token tokens.css. Focus-visible: 2px ring accent
(`box-shadow: 0 0 0 2px var(--accent)`), offset 2px. Semua kontrol interaktif
element native (`<button>`, `<input>`, `<textarea>`) — tidak ada div-click.

```
AppShell
  layout    grid: sidebar 224px | center 1fr | right panel 360px; header 52px
  states    normal; <1100px panel jadi drawer toggle (toggle button di header)
  used on   S01

SidebarNav
  content   identitas app (nama app, subtitle), nav item aktif "Text to Speech" (pill surface-2), status backend (dot hijau "Connected" / merah "Offline")
  states    active (surface-2 bg, text penuh), hover (surface-2)
  a11y      <nav> + aria-current="page"
  used on   S01

EditorBlock (per speaker)
  anatomy   header (VoiceChip + TagToolbar + remove block) + textarea autos  + footer (char count kecil)
  states    focus (border-input), typing, error (border danger + pesan), disabled saat render
  a11y      <textarea aria-label="Script for <voice name>">; label voice terlihat di chip
  used on   S01

VoiceChip (button, buka voice picker)
  anatomy   avatar 24px (gradient deterministik dari hash nama) + nama voice + caret
  states    default, hover (surface-2), focus-visible ring, active picker terbuka
  a11y      <button aria-haspopup="dialog" aria-label="Change voice: <name>">
  used on   S01 (header block + row settings)

TagToolbar
  anatomy   deretan pill kecil tag (whispering, tense, urgent, …) + tanda "+" buka vocab lengkap
  behavior  klik = sisip `[tag]` di posisi kursor textarea block itu
  states    hover surface-2, disabled saat render
  a11y      <button aria-label="Insert tag [whispering]">
  used on   S01 (header block)

TagHighlight (visual, di textarea — layer overlay)
  behavior  regex dari TAGS; tag match di-render span accent; overlay sinkron scroll dengan textarea
  used on   S01 (EditorBlock)

AddSpeakerButton
  anatomy   pill outline dashed "+ Add speaker"
  behavior  block baru dengan voice default = voice pertama tidak terpakai
  used on   S01

GenerateBar (footer center)
  anatomy   char count total + tombol primary pill "Generate speech" → jadi "Rendering 2/5…" (disabled, spinner) → "Regenerate speech"
  states    idle, rendering (disabled + label progress), done, error (danger text + retry)
  a11y      aria-live="polite" announce status render
  used on   S01

VoicePickerModal
  anatomy   dialog 960px: search field + filter chips (gender: all/female/male; use_case unik dari katalog) + list 94 VoiceRow + preview bar bawah
  states    open (focus trap, Esc close, klik backdrop close), searching (filter), playing preview
  a11y      role="dialog" aria-modal, focus pertama ke search, fokus kembali ke VoiceChip saat close
  used on   S02

VoiceRow
  anatomy   avatar gradient + nama + descriptive + use_case tag kecil + play button
  states    hover (surface-2 + tombol Use muncul), selected (border accent), playing (avatar jadi disc pause)
  a11y      <button role="option"> di listbox; Enter = Use; Space/preview button = play preview
  used on   S02

BottomPlayer
  anatomy   full-width bawah center: label (teks singkat + "Generation") | rewind 10 / play-pause / forward 10 | scrubber + time | download | collapse
  states    hidden (sebelum generate), playing, paused, scrubbing; collapsed = handle tipis
  a11y      <audio> tersembunyi sebagai engine; tombol berlabel; slider scrubber role="slider" dengan aria-valuenow
  used on   S03

SettingsPanel (kanan)
  anatomy   tabs "Settings" (History = F3, disabled dengan title "Coming soon")
  rows      Voice row (VoiceChip → picker), Model row (read-only "VoxCPM2 · Indonesian"), Speed slider 0.7–1.2 (default 1.0, tampil nilai), Gap between blocks slider 0–1000ms
  states    disabled semua saat render berjalan
  a11y      <input type="range"> dengan label terlihat + output nilai
  used on   S01

SegmentProgress (saat render)
  anatomy   list segmen: "1/5 · Mizan — neutral — rendering…" (spinner) / done (check) / failed (danger + Retry)
  states    pending, rendering, done, failed
  a11y      aria-live list
  used on   S01 (di GenerateBar area / panel)
```

Ikon: inline SVG stroke 1.5px (play, pause, download, plus, x, chevron, search,
rewind, forward, volume) — bentuk generik open style (mirip Lucide), digambar
sendiri, 24px viewBox.
