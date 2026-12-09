// language: JavaScript, file: app/js/history.js
// Generation history in IndexedDB. Meta and audio live in separate stores so
// listing never reads the (potentially huge) WAV blobs. Capped — the oldest
// entry rotates out.
const DB_NAME = "voice-app";
const META = "meta";
const AUDIO = "audio";
const CAP = 20;

let dbPromise = null;

function db() {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains(META)) d.createObjectStore(META, { keyPath: "id", autoIncrement: true });
      if (!d.objectStoreNames.contains(AUDIO)) d.createObjectStore(AUDIO);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return db().then((d) => new Promise((resolve, reject) => {
    const req = fn(d.transaction(store, mode).objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

export async function saveGeneration({ title, blocks, speed, gapMs, seed, audioBlob }) {
  const id = await tx(META, "readwrite", (s) => s.add({ title, blocks, speed, gapMs, seed, createdAt: Date.now() }));
  await tx(AUDIO, "readwrite", (s) => s.put(audioBlob, id));
  // cap: keys only, no blob reads
  const keys = (await tx(META, "readonly", (s) => s.getAllKeys())).sort((a, b) => a - b);
  const excess = keys.slice(0, Math.max(0, keys.length - CAP));
  for (const k of excess) {
    await deleteGeneration(k);
  }
  return id;
}

export function listHistory() {
  return tx(META, "readonly", (s) => s.getAll()); // newest-first ordering is the caller's job
}

export function getGeneration(id) {
  return tx(META, "readonly", (s) => s.get(id));
}

export function getAudio(id) {
  return tx(AUDIO, "readonly", (s) => s.get(id));
}

export async function deleteGeneration(id) {
  await tx(AUDIO, "readwrite", (s) => s.delete(id));
  return tx(META, "readwrite", (s) => s.delete(id));
}

export function fmtRelative(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ts).toLocaleDateString();
}
