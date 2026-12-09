// language: JavaScript, file: app/js/render.js
// Render pipeline: blocks -> per-segment jobs -> sequential backend calls ->
// concatenated single WAV. `results` caches finished segments by job key so a
// failed render retries only what is missing (invariant: no re-render of
// successful segments).
import { parseSegments } from "./tags.js";
import { generateSegment } from "./api.js";
import { concatWav, makeSilence, wavInfo } from "./wav.js";

// Flatten blocks into jobs: one per tagged/untagged segment.
export function planJobs(blocks, globalSpeed) {
  const jobs = [];
  blocks.forEach((block, bi) => {
    parseSegments(block.text).forEach((seg, si) => {
      jobs.push({
        key: `${bi}:${si}`,
        blockIdx: bi,
        segIdx: si,
        voice: block.profile_id,
        input: seg.text,
        instruct: seg.instruct || null,
        speed: seg.tag ? seg.speed : globalSpeed,
        label: `${block.name} — ${seg.tag ? `[${seg.tag}]` : "neutral"}`,
      });
    });
  });
  return jobs;
}

// Render everything; throws on the first failed job with context attached.
// onProgress(done, total, job, phase) — phase "render" while generating,
// "concat" once at the end.
export async function renderAll({ blocks, speed, gapMs, results, onProgress }) {
  const jobs = planJobs(blocks, speed);
  if (jobs.length === 0) throw new Error("Nothing to generate — the script is empty.");
  const buffers = new Map();
  let done = 0;
  for (const job of jobs) {
    let buf = results.get(job.key);
    if (!buf) {
      onProgress(done, jobs.length, job, "render");
      try {
        buf = await generateSegment(job);
      } catch (err) {
        err.job = job;
        throw err;
      }
      results.set(job.key, buf);
    }
    buffers.set(job.key, buf);
    done++;
    onProgress(done, jobs.length, job, "render");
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
