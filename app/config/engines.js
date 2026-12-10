// language: JavaScript, file: app/config/engines.js
// TTS engine catalog — the ONLY place engine differences live. The renderer
// and API layer read these policies so a new engine is one row here.
// Per-engine contract verified against VoiceStudio backend code
// (openai_compat.py + tts_backend.py + engines/indextts/__init__.py):
//   knobs        — engine honors guidance_scale/num_step (false = the speech
//                  route 400s on them, so they must never be sent)
//   language     — code sent as `language`; null = engine rejects "id"
//                  (IndexTTS2: zh/en/ja/es/ar) and picks its own via script
//                  detection, so the field is omitted entirely
//   instructField— where delivery direction goes. VoxCPM2/OmniVoice read
//                  `instruct` (OmniVoice sanitizes it to its tag vocabulary);
//                  IndexTTS2 ignores `instruct` and maps `description` to its
//                  text-emotion prompt (emo_text).
export const ENGINES = {
  voxcpm2:   { id: "voxcpm2",   label: "VoxCPM2",   knobs: true,  language: "id", instructField: "instruct" },
  omnivoice: { id: "omnivoice", label: "OmniVoice", knobs: true,  language: "id", instructField: "instruct" },
  indextts2: { id: "indextts2", label: "IndexTTS2", knobs: false, language: null, instructField: "description" },
};

export const DEFAULT_ENGINE = "voxcpm2";

export function engineOf(model) {
  return ENGINES[model] ?? ENGINES[DEFAULT_ENGINE];
}
