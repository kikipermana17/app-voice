// language: JavaScript, file: app/js/api.js
// Single backend call. Callers MUST run these sequentially — the backend's
// CPU worker pool has one worker; parallel calls queue into 503 saturation.
const BASE = "http://127.0.0.1:3900";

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
