// language: JavaScript, file: app/js/render.js
// Render pipeline: blocks -> per-segment jobs -> sequential backend calls ->
// concatenated single WAV. Job keys hash the full request, so "Regenerate"
// after editing one block re-renders only the changed segments — unchanged
// segments come back from the results cache instantly.
import { parseSegments } from "./tags.js";
import { generateSegment } from "./api.js";
import { concatWav, makeSilence, wavInfo } from "./wav.js";

// FNV-1a — deterministic, cheap, good enough for a cache key.
export function jobHash(voice, input, instruct, speed, seed) {
  const s = `${voice}|${input}|${instruct ?? ""}|${speed}|${seed}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

export function planJobs(blocks, { globalSpeed, seed }) {
  const jobs = [];
  blocks.forEach((block, bi) => {
    parseSegments(block.text).forEach((seg, si) => {
      const speed = seg.tag ? seg.speed : globalSpeed;
      const instruct = seg.instruct || null;
      jobs.push({
        key: `${bi}:${si}:${jobHash(block.profile_id, seg.text, instruct, speed, seed)}`,
        blockIdx: bi,
        segIdx: si,
        voice: block.profile_id,
        input: seg.text,
        instruct,
        speed,
        seed,
        label: `${block.name} — ${seg.tag ? `[${seg.tag}]` : "neutral"}`,
      });
    });
  });
  return jobs;
}

// Render everything; throws on the first failed job with context attached.
// onProgress(done, total, job, phase) — phase "render" while generating,
// "concat" once at the end. Cached jobs report job.cached = true.
export async function renderAll({ blocks, speed, gapMs, seed, results, onProgress }) {
  const jobs = planJobs(blocks, { globalSpeed: speed, seed });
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
  const ordered = [];
  const lastBlockIdx = Math.max(...jobs.map((j) => j.blockIdx));
  let fmt = null;
  for (const job of jobs) {
    const buf = buffers.get(job.key);
    ordered.push(buf);
    if (job.blockIdx !== lastBlockIdx && job.segIdx === lastSegIdxOfBlock(jobs, job.blockIdx) && gapMs > 0) {
      fmt ||= wavInfo(buf);
      ordered.push(makeSilence(fmt, gapMs));
    }
  }
  return concatWav(ordered);
}

function lastSegIdxOfBlock(jobs, blockIdx) {
  return Math.max(...jobs.filter((j) => j.blockIdx === blockIdx).map((j) => j.segIdx));
}
