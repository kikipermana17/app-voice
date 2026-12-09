// language: JavaScript, file: app/js/voices.js
// Merge the 94-voice catalog with the profile map; deterministic avatars.
export async function loadVoices() {
  const [map, catalog] = await Promise.all([
    fetch("/scripts/voice-map.json").then((r) => r.json()),
    fetch("/voices-narration-v4.json").then((r) => r.json()),
  ]);
  if (!Array.isArray(map) || map.length === 0) throw new Error("voice-map.json empty or invalid");
  const byName = new Map((catalog.voices || []).map((v) => [v.name, v]));
  return map.map((m) => {
    const c = byName.get(m.name) || {};
    return {
      profile_id: m.profile_id,
      folder: m.folder,
      name: m.name,
      gender: c.gender || "unknown",
      descriptive: c.descriptive || "",
      use_case: c.use_case || "",
    };
  });
}

// Deterministic gradient + initial per voice name (no external assets).
export function avatarData(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  return {
    style: `background: linear-gradient(135deg, hsl(${hue} 65% 46%), hsl(${(hue + 45) % 360} 65% 34%))`,
    initial: (name.split(" ")[0] || "?").slice(0, 1).toUpperCase(),
  };
}
