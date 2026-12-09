// language: JavaScript, file: app/config/tags.js
// Expression tag vocabulary — the ONLY place delivery styles are defined.
// Add a row and the editor toolbar, parser and renderer pick it up; no other
// code changes. Key = tag name (written inline as [key]), value = the
// VoxCPM2 instruct text and the per-segment speed multiplier.
export const TAGS = {
  whispering: { instruct: "Whispered, hushed, intimate delivery, very soft and breathy voice.", speed: 0.9 },
  tense: { instruct: "Tense, suspenseful delivery, low and guarded, holding breath.", speed: 0.95 },
  urgent: { instruct: "Urgent, pressing delivery, fast and determined.", speed: 1.15 },
  dramatic: { instruct: "Dramatic theatrical delivery with wide dynamic range and gravitas.", speed: 1.0 },
  warm: { instruct: "Warm, affectionate, gentle tone, like speaking to someone dear.", speed: 0.95 },
  joyful: { instruct: "Joyful, bright, cheerful energy, smiling voice.", speed: 1.05 },
  eerie: { instruct: "Eerie, ominous, unsettling tone, slow and cold.", speed: 0.9 },
  sad: { instruct: "Sorrowful, heavy, dejected delivery, low energy.", speed: 0.9 },
  angry: { instruct: "Angry, furious delivery, raised voice, sharp articulation.", speed: 1.1 },
  calm: { instruct: "Calm, composed, steady delivery, unhurried.", speed: 0.95 },
  excited: { instruct: "Excited, high-energy, enthusiastic delivery.", speed: 1.1 },
  serious: { instruct: "Serious, grave, authoritative delivery.", speed: 0.95 },
  curious: { instruct: "Curious, inquisitive, wondering tone.", speed: 1.0 },
  sarcastic: { instruct: "Sarcastic, dry, mocking tone with a smirk.", speed: 1.0 },
  softly: { instruct: "Very soft, quiet, delicate delivery.", speed: 0.9 },
  loudly: { instruct: "Loud, powerful, projected voice.", speed: 1.05 },
};

// Toolbar order (the pills shown per block).
export const TOOLBAR_TAGS = [
  "whispering", "tense", "urgent", "dramatic", "warm", "joyful", "eerie",
  "sad", "angry", "calm", "excited", "serious", "curious", "sarcastic",
  "softly", "loudly",
];
