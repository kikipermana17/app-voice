// language: JavaScript, file: app/js/tags.js
// Parse inline expression tags into render segments. Tag regex is built from
// the TAGS vocabulary, so config changes need no code change here.
import { TAGS } from "../config/tags.js";

const TAG_KEYS = Object.keys(TAGS);
const RE_SOURCE = `\\[(${TAG_KEYS.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\]`;

export function tagRegex() {
  return new RegExp(RE_SOURCE, "g");
}

// "Halo [whispering] dunia [tense] bro" ->
//   [{text:"Halo"}, {text:"dunia", tag:"whispering", …}, {text:"bro", tag:"tense", …}]
// Unknown [bracket] text is left as literal text. Empty segments are dropped.
export function parseSegments(text) {
  const segs = [];
  let active = null;
  let cursor = 0;
  for (const m of text.matchAll(tagRegex())) {
    const before = text.slice(cursor, m.index);
    if (before.trim()) segs.push(makeSeg(before, active));
    active = m[1];
    cursor = m.index + m[0].length;
  }
  const rest = text.slice(cursor);
  if (rest.trim()) segs.push(makeSeg(rest, active));
  return segs;
}

function makeSeg(rawText, tag) {
  const seg = { text: rawText.trim() };
  if (tag) {
    seg.tag = tag;
    seg.instruct = TAGS[tag].instruct;
    seg.speed = TAGS[tag].speed;
  }
  return seg;
}
