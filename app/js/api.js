// language: JavaScript, file: app/js/api.js
// Single backend call. Callers MUST run these sequentially — the backend's
// worker pool has one generate worker; parallel calls queue into 503 saturation.
// BASE: local backend by default; a Colab GPU backend overrides it via
// ?api=<tunnel-url> (persisted to localStorage) — auth.py grants the loopback
// principal to the tunnel's local proxy, so no key header is needed.
function resolveBase() {
  if (typeof location === "undefined") return "http://127.0.0.1:3900"; // node (selftest)
  const override = new URLSearchParams(location.search).get("api");
  if (override) {
    const url = override.startsWith("http") ? override : `https://${override}`;
    localStorage.setItem("api-base", url);
    return url;
  }
  return localStorage.getItem("api-base") || "http://127.0.0.1:3900";
}

// Remote (tunnel) backend: uvicorn rewrites the client IP from X-Forwarded-For,
// so auth.py sees an anonymous peer — requests must carry the backend's
// OMNIVOICE_API_KEY as a Bearer token. Supplied once via ?key= and persisted.
function resolveKey() {
  if (typeof location === "undefined") return ""; // node (selftest)
  const override = new URLSearchParams(location.search).get("key");
  if (override) {
    localStorage.setItem("api-key", override);
    return override;
  }
  return localStorage.getItem("api-key") || "";
}

const BASE = resolveBase();
const KEY = resolveKey();

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Generate one segment. `instruct` only works on this route (never /elevenlabs).
// Output is MP3 (MPEG-1 L3 mono 48 kHz 128 kbps CBR — backend ffmpeg lame).
// The engine catalog decides what may be sent: engines without knob support
// 400 on guidance_scale/num_step, engines that can't speak "id" 400 on the
// language field, and IndexTTS2 reads emotion from `description`, not `instruct`.
import { engineOf } from "../config/engines.js";

export async function generateSegment({ model, voice, input, instruct, speed, seed, guidance_scale, num_step }) {
  const engine = engineOf(model);
  const payload = {
    model: engine.id,
    voice,
    input,
    speed,
    seed,
    response_format: "mp3",
  };
  if (engine.language) payload.language = engine.language;
  if (engine.knobs) {
    if (guidance_scale) payload.guidance_scale = guidance_scale;
    if (num_step) payload.num_step = num_step;
  }
  if (instruct && engine.instructField) payload[engine.instructField] = instruct;
  const headers = { "content-type": "application/json" };
  if (KEY) headers.authorization = `Bearer ${KEY}`;
  const res = await fetch(`${BASE}/v1/audio/speech`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error?.message) msg = body.error.message;
    } catch { /* non-JSON body — keep the status line */ }
    throw new ApiError(res.status, msg);
  }
  return res.arrayBuffer();
}

// "ok" | "nokey" (401: backend up, key missing/wrong) | "off" (unreachable).
export async function backendStatus() {
  try {
    const headers = {};
    if (KEY) headers.authorization = `Bearer ${KEY}`;
    const res = await fetch(`${BASE}/.well-known/voicestudio-speech`, { headers, signal: AbortSignal.timeout(5000) });
    if (res.ok) return "ok";
    return res.status === 401 ? "nokey" : "off";
  } catch {
    return "off";
  }
}
