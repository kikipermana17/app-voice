# Colab GPU backend

Render di GPU Colab gratis (T4) alih-alih CPU laptop: audio 2 menit =
menit-an. Backend jalan di VM Colab, app tetap diserve lokal; backend
diekspos lewat **named tunnel Cloudflare milik sendiri**:
`https://voice.mydevsite.my.id` — URL-nya **tetap sama tiap sesi**, jadi
app cukup diarahkan sekali.

```
[Colab GPU VM]                                    [laptop]
VoiceStudio backend 127.0.0.1:3900                node app/serve.mjs :3930
   ↑ cloudflared connector (token, named tunnel)  browser ?api=…&key=…
   → https://voice.mydevsite.my.id ← HTTPS ←——————— (sekali; tersimpan)
```

Dua clone di VM: repo app (public) + backend upstream `VoiceStudio`
(git-ignored di repo, di-clone dari `VoiceStudio-Labs/VoiceStudio` pin
commit yang sama dengan mirror lokal, lalu di-symlink ke
`app-voice/VoiceStudio`).

## One-time setup

1. **voice.zip ke Google Drive** — upload `voice.zip` (repo root, 94 folder
   voice) ke My Drive root.
2. **Weights + data persist di Drive** lewat `HF_HOME` /
   `OMNIVOICE_DATA_DIR` — diunduh/dibuat sekali, dipakai ulang tiap sesi.
3. **Cloudflare tunnel** (dashboard, sekali saja): Zero Trust → Networks →
   Tunnels → create tunnel `voice` (Cloudflared). Token-nya disimpan sebagai
   secret Colab **`CF_TUNNEL_TOKEN`** (🔑, notebook access ON). Route:
   **Add a route → Published application** — hostname
   `voice.mydevsite.my.id`, service `http://localhost:3900` (CNAME dibuat
   otomatis). **Jangan** jalankan connector di laptop — connector hanya di
   notebook; connector kedua di mesin lain akan mencuri setengah trafik.
4. **Secret `VS_API_KEY`** (opsional, disarankan): string acak panjang
   apa pun. Dengan ini key (dan URL app `&key=`) **permanen antar sesi**.
   Tanpa ini: key acak baru tiap restart penuh, URL baru harus dibuka
   ulang sekali.

## Setiap sesi

1. Buka `colab/backend.ipynb` di Colab → Runtime type **GPU** →
   **Run all** (semua cell idempotent; `uv sync` re-download torch CUDA
   tiap VM baru — beberapa menit).
2. Notebook otomatis: mount Drive → clone → sync → pasang engine voxcpm →
   boot backend (dengan API key) → import 94 profile → **warm-up**
   (load model di sini, bukan di request browser pertama) → tunnel.
3. Cell terakhir print URL app: `http://localhost:3930/?api=https://voice.mydevsite.my.id&key=…`
   — buka **sekali** di browser laptop. Kalau `VS_API_KEY` diset, URL ini
   tidak pernah berubah; cukup refresh `http://localhost:3930` di sesi
   berikutnya.

## IndexTTS2 (opsional)

Cell "IndexTTS2 (optional engine)" jalan otomatis di Run all, sebelum
tunnel. Run pertama: clone `index-tts` (tag `v2.5.0`) + download
checkpoints **~6 GB sekali selamanya** ke Drive (`MyDrive/index-tts`).
Run berikutnya hanya rebuild venv sidecar Python 3.12 (~4 GB pip install,
menit-an) + auto-accept lisensi `IndexTeam/IndexTTS-2.5` (persist di
Drive). Setelah hijau: pilih **IndexTTS2** di dropdown Model app.

Catatan engine: bahasa zh/en/ja/es/ar — **tidak ada Indonesia** (naskah
Indonesia dibaca dengan akses non-id, engine deteksi skrip sendiri);
emosi via `description`, slider Stability/Similarity dimatikan otomatis
(knob ditolak 400). Pindah engine = evict + load ulang model (~menit).

## Kenapa butuh API key

Route tunnel menulis ulang IP klien dari `X-Forwarded-For` (uvicorn
default: proxy-headers ON untuk peer loopback — cloudflared adalah peer
loopback), jadi request browser sampai sebagai **anonim**, bukan loopback.
Backend dengan `OMNIVOICE_API_KEY` menolak semua request remote tanpa key
(401). App mengirim `Authorization: Bearer` dari parameter `?key=` /
localStorage. Domain publik = key wajib; URL dengan `&key=` jangan
dibagikan.

## Kembali ke backend CPU lokal

Buka `http://localhost:3930/?api=http://127.0.0.1:3900` sekali (reset
override yang tersimpan) — key lama yang tersisa di localStorage tidak
mengganggu: backend lokal mengabaikan Bearer pada peer loopback
(`backend/core/auth.py` short-circuit loopback sebelum evaluasi kredensial).

## Notes

- **Warm-up cell**: Cloudflare memotong koneksi edge di ~100 detik (plan
  gratis). Load model dari Drive + generate pertama melebihi itu → browser
  melihat `NetworkError`. Makanya notebook melakukan satu generate lokal
  (loopback, tanpa batas) untuk memanaskan model sebelum browser dipakai.
- Generate tetap sequential (satu worker); kecepatan GPU adalah per segmen.
- Sesi Colab mati setelah idle timeout → Run all lagi; kalau `VS_API_KEY`
  diset, tidak ada URL baru yang perlu dibuka.
- Cloudflared di laptop: **hapus** (`net stop cloudflared` +
  `sc delete cloudflared`) — sudah dibersihkan; jangan dipasang ulang.
