// language: JavaScript, file: app/js/selftest.mjs, runtime: node app/js/selftest.mjs
// Self-check for the pure logic (tags parser, MP3 silence frames, settings
// knobs, job keys). No framework. The DOM/UI/render pipeline modules are
// exercised in the browser instead.
import assert from "node:assert/strict";
import { parseSegments, tagRegex } from "./tags.js";
import { silenceMp3 } from "./mp3.js";
import { deriveKnobs, planJobs, jobHash } from "./render.js";
import { engineOf, ENGINES, DEFAULT_ENGINE } from "../config/engines.js";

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

// ── MP3 silence frames ──
// 100 ms -> round(100/24) = 4 frames x 384 bytes
const sil = silenceMp3(100);
assert.equal(sil.byteLength, 4 * 384);
assert.deepEqual([...sil.slice(0, 4)], [0xff, 0xfb, 0x90, 0x00]); // MPEG1 L3 128k 48k mono
assert.ok(sil.slice(4, 384).every((b) => b === 0)); // side info + main data all zero
assert.equal(silenceMp3(0).byteLength, 0);
assert.equal(silenceMp3(-5).byteLength, 0);
// every repeat is a complete frame (multiple-of-384, headers at frame starts)
for (let i = 0; i < sil.byteLength; i += 384) {
  assert.equal(sil[i], 0xff);
  assert.equal(sil[i + 1], 0xfb);
}

// ── settings knobs (ElevenLabs labels -> VoxCPM2 params) ──
const mid = deriveKnobs({ stability: 50, similarity: 50 });
assert.equal(mid.guidance_scale, 2.5);
assert.equal(mid.num_step, 20);
const lo = deriveKnobs({ stability: 0, similarity: 0 });
assert.equal(lo.guidance_scale, 1.0);
assert.equal(lo.num_step, 8);
const hi = deriveKnobs({ stability: 100, similarity: 100 });
assert.equal(hi.guidance_scale, 4.0);
assert.equal(hi.num_step, 32);

// ── engine policies (dropdown → payload contract) ──
assert.equal(DEFAULT_ENGINE, "voxcpm2");
assert.equal(engineOf("voxcpm2").language, "id");
assert.equal(engineOf("indextts2").knobs, false);          // no guidance/num_step → must not send
assert.equal(engineOf("indextts2").language, null);         // no "id" → field omitted
assert.equal(engineOf("indextts2").instructField, "description"); // emotion prompt, not instruct
assert.equal(engineOf("omnivoice").instructField, "instruct");
assert.equal(engineOf("bogus").id, "voxcpm2");              // unknown id falls back safe
assert.ok(Object.keys(ENGINES).includes("indextts2"));

// model is part of the job key → switching engines re-renders
const mkE = (text) => [{ profile_id: "v", name: "V", text }];
const vx = planJobs(mkE("Halo"), { globalSpeed: 1, seed: 42, model: "voxcpm2" });
const ix = planJobs(mkE("Halo"), { globalSpeed: 1, seed: 42, model: "indextts2" });
assert.notEqual(vx[0].key, ix[0].key);
assert.equal(ix[0].model, "indextts2");
// engine without knobs: knob values are null and nudging the sliders
// cannot change the key (they are never sent)
assert.equal(ix[0].guidance_scale, null);
assert.equal(ix[0].num_step, null);
const ix2 = planJobs(mkE("Halo"), { globalSpeed: 1, seed: 42, model: "indextts2", settings: { stability: 90, similarity: 90 } });
assert.equal(ix[0].key, ix2[0].key);
// engines with knobs: slider changes still invalidate
const om1 = planJobs(mkE("Halo"), { globalSpeed: 1, seed: 42, model: "omnivoice" });
const om2 = planJobs(mkE("Halo"), { globalSpeed: 1, seed: 42, model: "omnivoice", settings: { stability: 90, similarity: 50 } });
assert.notEqual(om1[0].key, om2[0].key);
assert.equal(om1[0].guidance_scale, 2.5); // knobs flow for knob-capable engines

// ── job keys (regen-single-segment semantics) ──
assert.equal(jobHash("v", "a", null, 1, 42, 2.5, 20), jobHash("v", "a", null, 1, 42, 2.5, 20));
const mk = (text) => [{ profile_id: "v", name: "V", text }];
const base = planJobs(mk("Halo"), { globalSpeed: 1, seed: 42 });
assert.equal(base[0].key, planJobs(mk("Halo"), { globalSpeed: 1, seed: 42 })[0].key); // stable
assert.notEqual(base[0].key, planJobs(mk("Halo dua"), { globalSpeed: 1, seed: 42 })[0].key); // text edit → new key
assert.notEqual(base[0].key, planJobs(mk("Halo"), { globalSpeed: 1, seed: 7 })[0].key); // seed edit → new key
assert.notEqual(base[0].key, planJobs(mk("Halo"), { globalSpeed: 1, seed: 42, settings: { stability: 90, similarity: 50 } })[0].key); // settings edit → new key
assert.equal(base[0].num_step, 20); // default settings flow into every job
// editing one block leaves the other block's segment key untouched
const two1 = planJobs([{ profile_id: "a", name: "A", text: "satu" }, { profile_id: "b", name: "B", text: "dua" }], { globalSpeed: 1, seed: 42 });
const two2 = planJobs([{ profile_id: "a", name: "A", text: "satu diubah" }, { profile_id: "b", name: "B", text: "dua" }], { globalSpeed: 1, seed: 42 });
assert.notEqual(two1[0].key, two2[0].key);
assert.equal(two1[1].key, two2[1].key);

console.log("selftest OK: tags parser + mp3 silence + settings knobs + engine policies + job keys");
