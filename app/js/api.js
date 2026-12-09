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

const BASE = resolveBase();

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Generate one segment. `instruct` only works on this route (never /elevenlabs).
export async function generateSegment({ voice, input, instruct, speed, seed }) {
  const payload = {
    model: "voxcpm2",
    voice,
    input,
    language: "id",
    speed,
    seed,
    response_format: "wav",
  };
  if (instruct) payload.instruct = instruct;
  const res = await fetch(`${BASE}/v1/audio/speech`, {
    method: "POST",
    headers: { "content-type": "application/json" },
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

export async function backendHealthy() {
  try {
    const res = await fetch(`${BASE}/.well-known/voicestudio-speech`, { signal: AbortSignal.timeout(5000) });
    return res.ok;
  } catch {
    return false;
  }
}
