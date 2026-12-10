// language: JavaScript, file: app/js/render.js
// Render pipeline: blocks -> per-segment jobs -> sequential backend calls ->
// one MP3 Blob (byte-level frame concat, silence frames for block gaps).
// Job keys hash the full request, so "Regenerate" after editing one block
// re-renders only the changed segments — unchanged segments come back from
// the results cache instantly.
import { parseSegments } from "./tags.js";
import { generateSegment } from "./api.js";
import { silenceMp3 } from "./mp3.js";
import { engineOf } from "../config/engines.js";

// FNV-1a — deterministic, cheap, good enough for a cache key.
export function jobHash(voice, input, instruct, speed, seed, guidance, steps) {
  const s = `${voice}|${input}|${instruct ?? ""}|${speed}|${seed}|${guidance}|${steps}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

// ElevenLabs-style labels mapped to real VoxCPM2 knobs:
// Stability -> guidance_scale (how strictly the engine follows the reference
// and delivery direction; higher = more consistent delivery).
// Similarity -> num_step (iterative unmasking steps; higher = closer match
// to the reference voice). 0-100 sliders, backend-native ranges.
export function deriveKnobs({ stability, similarity }) {
  return {
    guidance_scale: 1 + 3 * (stability / 100), // 1.0..4.0, default 2.5
    num_step: Math.round(8 + 24 * (similarity / 100)), // 8..32, default 20
  };
}

export function planJobs(blocks, { globalSpeed, seed, model, settings = { stability: 50, similarity: 50 } }) {
  const engine = engineOf(model);
  // Knobs only exist for engines that honor them — on the others they are
  // never sent, so they must not change the cache key either (nudging a
  // disabled slider can't invalidate nothing).
  const { guidance_scale, num_step } = engine.knobs ? deriveKnobs(settings) : { guidance_scale: null, num_step: null };
  const jobs = [];
  blocks.forEach((block, bi) => {
    parseSegments(block.text).forEach((seg, si) => {
      const speed = seg.tag ? seg.speed : globalSpeed;
      const instruct = seg.instruct || null;
      jobs.push({
        key: `${model}:${bi}:${si}:${jobHash(block.profile_id, seg.text, instruct, speed, seed, guidance_scale, num_step)}`,
        blockIdx: bi,
        segIdx: si,
        model: engine.id,
        voice: block.profile_id,
        input: seg.text,
        instruct,
        speed,
        seed,
        guidance_scale,
        num_step,
        label: `${block.name} — ${seg.tag ? `[${seg.tag}]` : "neutral"}`,
      });
    });
  });
  return jobs;
}

// Render everything; throws on the first failed job with context attached.
// onProgress(done, total, job, phase) — phase "render" while generating,
// "concat" once at the end. Cached jobs report job.cached = true.
// Returns a Blob (audio/mpeg, 48 kHz 128 kbps mono).
export async function renderAll({ blocks, speed, gapMs, seed, model, settings, results, onProgress }) {
  const jobs = planJobs(blocks, { globalSpeed: speed, seed, model, settings });
  if (jobs.length === 0) throw new Error("Nothing to generate — the script is empty.");
  const buffers = new Map();
  let done = 0;
  for (const job of jobs) {
    let buf = results.get(job.key);
    if (buf) job.cached = true;
    else onProgress(done, jobs.length, job, "render");
    try {
      if (!buf) {
        buf = await generateSegment(job);
        results.set(job.key, buf);
      }
      buffers.set(job.key, buf);
      done++;
      onProgress(done, jobs.length, job, "render");
    } catch (err) {
      err.job = job;
      throw err;
    }
  }
  onProgress(jobs.length, jobs.length, null, "concat");

  // Assemble in block order with the pause between blocks.
  const parts = [];
  const lastBlockIdx = Math.max(...jobs.map((j) => j.blockIdx));
  for (const job of jobs) {
    parts.push(buffers.get(job.key));
    if (job.blockIdx !== lastBlockIdx && job.segIdx === lastSegIdxOfBlock(jobs, job.blockIdx) && gapMs > 0) {
      parts.push(silenceMp3(gapMs));
    }
  }
  return new Blob(parts, { type: "audio/mpeg" });
}

function lastSegIdxOfBlock(jobs, blockIdx) {
  return Math.max(...jobs.filter((j) => j.blockIdx === blockIdx).map((j) => j.segIdx));
}
