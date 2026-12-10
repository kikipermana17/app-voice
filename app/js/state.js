// language: JavaScript, file: app/js/state.js
// App state. Blocks carry the speaker's profile; text holds inline tags.
let nextId = 1;

export const state = {
  voices: [],   // [{profile_id, folder, name, gender, descriptive, use_case}]
  blocks: [],   // [{id, profile_id, name, text}]
  speed: 1.0,   // global speed for untagged segments
  gapMs: 300,   // silence between blocks
  seed: 42,     // fixed seed → reproducible renders
  model: "voxcpm2", // active TTS engine (see app/config/engines.js)
  settings: { stability: 50, similarity: 50 }, // → guidance_scale / num_step (see render.js deriveKnobs)
  rendering: false,
  activeBlockId: null, // block whose voice the right panel shows
};

export function createBlock(voice, text = "") {
  const block = { id: nextId++, profile_id: voice.profile_id, name: voice.name, text };
  state.blocks.push(block);
  return block;
}

// A fresh block gets the first voice not yet used (falls back to voice 0).
export function nextUnusedVoice() {
  const used = new Set(state.blocks.map((b) => b.profile_id));
  return state.voices.find((v) => !used.has(v.profile_id)) || state.voices[0];
}

// Rebuild blocks from a history snapshot, ids from the same counter as
// createBlock so they can never collide.
export function restoreBlocks(snapshots) {
  state.blocks = snapshots.map((b) => ({ id: nextId++, ...b }));
  state.activeBlockId = state.blocks[0]?.id ?? null;
  return state.blocks;
}

export function getBlock(id) {
  return state.blocks.find((b) => b.id === id);
}

export function totalChars() {
  return state.blocks.reduce((n, b) => n + b.text.length, 0);
}
