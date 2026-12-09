# Colab GPU backend

Render on a free Colab GPU instead of the laptop CPU (audio 2 menit:
menit-an, bukan 5–26 jam). Architecture: backend runs in Colab, the app
stays local; `cloudflared` exposes the backend at a public URL the app
calls.

```
[Colab GPU VM]                              [laptop]
VoiceStudio backend 127.0.0.1:3900          node app/serve.mjs :3930
   ↑ cloudflared quick tunnel ↑  ← HTTPS ←  browser ?api=<tunnel-url>
```

Two clones land on the VM: your app repo (public) and the upstream
`VoiceStudio` backend (git-ignored in your repo, so the notebook clones it
from `VoiceStudio-Labs/VoiceStudio` pinned to the same commit as the local
mirror, then symlinks it to `app-voice/VoiceStudio`).

## One-time setup

1. **voice.zip to Google Drive** — upload the existing `voice.zip`
   (repo root, 94 voice folders) to My Drive root.
2. Weights (~5 GB) and the profiles database persist on Drive via
   `HF_HOME` / `OMNIVOICE_DATA_DIR` — downloaded/created once, reused
   by every later session.

## Every session

1. Open `colab/backend.ipynb` in Colab → Runtime type **GPU** →
   **Run all** (cells are idempotent; `uv sync` re-downloads torch CUDA
   each new VM — a few minutes).
2. Last cell prints: `open on your laptop: http://localhost:3930/?api=https://xxx.trycloudflare.com`
3. Laptop: `node app/serve.mjs` (repo root), then open that URL in the
   browser. Done — generate as usual, render happens on the GPU.

Tunnel URL changes every session; re-open with the new `?api=` once —
it persists in localStorage, so plain `http://localhost:3930` keeps
using the last backend until overridden.

## Back to the local CPU backend

Open `http://localhost:3930/?api=http://127.0.0.1:3900` once (resets the
stored override), or clear the `api-base` key in localStorage.

## Notes

- **Why no API key**: cloudflared proxies from the Colab VM itself, so
  the backend sees a loopback TCP peer and grants the loopback
  principal (`backend/core/auth.py`). The random tunnel URL is the
  secret — don't share it while the session runs.
- Generate stays sequential (one worker); GPU speed is per segment.
- Colab sessions die after idle timeouts — re-run the notebook, paste
  the new `?api=` URL.
