// language: JavaScript, file: app/js/selftest.mjs, runtime: node app/js/selftest.mjs
// Self-check for the pure logic (tags parser, WAV concat). No framework.
// The DOM/UI/render pipeline modules are exercised in the browser instead.
import assert from "node:assert/strict";
import { parseSegments, tagRegex } from "./tags.js";
import { concatWav, makeSilence } from "./wav.js";

// ── parser ──
const segs = parseSegments("Halo [whispering] dunia [tense] bro");
assert.equal(segs.length, 3);
assert.deepEqual(segs[0], { text: "Halo" });
assert.equal(segs[1].text, "dunia");
assert.equal(segs[1].tag, "whispering");
assert.ok(segs[1].instruct.length > 10);
assert.equal(segs[1].speed, 0.9);
assert.equal(segs[2].tag, "tense");

// unknown brackets stay literal inside the current segment
const segs2 = parseSegments("[urgent] cepat [notatag] biasa");
assert.equal(segs2.length, 1);
assert.equal(segs2[0].tag, "urgent");
assert.match(segs2[0].text, /cepat \[notatag\] biasa/);

// tag-only text yields no empty segments
assert.equal(parseSegments("[whispering]   [tense] ").length, 0);

// regex finds all known tags in order
const found = [..."a [warm] b [sad] c".matchAll(tagRegex())].map((m) => m[1]);
assert.deepEqual(found, ["warm", "sad"]);

// ── WAV concat ──
const fmt = { format: 1, channels: 1, sampleRate: 24000, bitsPerSample: 16 };
const a = makeSilence(fmt, 100); // 100ms -> 2400 samples -> 4800 bytes
const b = makeSilence(fmt, 50);  // 1200 samples -> 2400 bytes
const joined = concatWav([a, b]);
assert.equal(joined.byteLength, 44 + 4800 + 2400);
const dv = new DataView(joined);
assert.equal(dv.getUint32(0, false), 0x52494646); // "RIFF"
assert.equal(dv.getUint32(4, true), 36 + 7200);
assert.equal(dv.getUint32(24, true), 24000);
assert.equal(dv.getUint32(40, true), 7200);

// format mismatch fails loudly
const otherFmt = { ...fmt, sampleRate: 16000 };
assert.throws(() => concatWav([a, makeSilence(otherFmt, 50)]), /format mismatch/);
assert.throws(() => concatWav([]), /no buffers/);

// ── job keys (regen-single-segment semantics) ──
import { planJobs, jobHash } from "./render.js";
assert.equal(jobHash("v", "a", null, 1, 42), jobHash("v", "a", null, 1, 42));
const mk = (text) => [{ profile_id: "v", name: "V", text }];
const base = planJobs(mk("Halo"), { globalSpeed: 1, seed: 42 });
assert.equal(base[0].key, planJobs(mk("Halo"), { globalSpeed: 1, seed: 42 })[0].key); // stable
assert.notEqual(base[0].key, planJobs(mk("Halo dua"), { globalSpeed: 1, seed: 42 })[0].key); // text edit → new key
assert.notEqual(base[0].key, planJobs(mk("Halo"), { globalSpeed: 1, seed: 7 })[0].key); // seed edit → new key
// editing one block leaves the other block's segment key untouched
const two1 = planJobs([{ profile_id: "a", name: "A", text: "satu" }, { profile_id: "b", name: "B", text: "dua" }], { globalSpeed: 1, seed: 42 });
const two2 = planJobs([{ profile_id: "a", name: "A", text: "satu diubah" }, { profile_id: "b", name: "B", text: "dua" }], { globalSpeed: 1, seed: 42 });
assert.notEqual(two1[0].key, two2[0].key);
assert.equal(two1[1].key, two2[1].key);

console.log("selftest OK: tags parser + wav concat + job keys");
