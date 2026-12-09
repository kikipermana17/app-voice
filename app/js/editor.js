// language: JavaScript, file: app/js/editor.js
// Script blocks: render, edit, tag insert, tag highlight, paste auto-split.
import { state, getBlock, createBlock, nextUnusedVoice, totalChars } from "./state.js";
import { TOOLBAR_TAGS } from "../config/tags.js";
import { tagRegex } from "./tags.js";
import { avatarData } from "./voices.js";
import { icons } from "./icons.js";

const els = {};
let onPickVoice = null; // (blockId) => void — set by main
let onChange = null;    // () => void — char count etc, set by main

export function initEditor({ pickVoice, change }) {
  onPickVoice = pickVoice;
  onChange = change;
  els.blocks = document.getElementById("blocks");
  els.add = document.getElementById("add-speaker");
  els.add.addEventListener("click", () => {
    createBlock(nextUnusedVoice());
    renderBlocks();
  });
}

export function renderBlocks() {
  els.blocks.replaceChildren(...state.blocks.map(blockEl));
  els.add.disabled = state.rendering;
  if (state.blocks.length > 1) {
    els.add.textContent = "+ Add speaker";
  }
  onChange?.();
}

function blockEl(block) {
  const el = document.createElement("section");
  el.className = "block" + (block.error ? " block-error" : "");
  el.dataset.id = block.id;

  const head = document.createElement("div");
  head.className = "block-head";
  head.append(voiceChipEl(block), toolbarEl(block));

  if (state.blocks.length > 1) {
    const sp = document.createElement("span");
    sp.className = "spacer";
    head.append(sp);
    const close = document.createElement("button");
    close.className = "block-close";
    close.type = "button";
    close.ariaLabel = "Remove block";
    close.innerHTML = icons.close;
    close.addEventListener("click", () => {
      state.blocks = state.blocks.filter((b) => b.id !== block.id);
      renderBlocks();
    });
    head.append(close);
  }

  const wrap = document.createElement("div");
  wrap.className = "editor-wrap";
  const hl = document.createElement("div");
  hl.className = "highlight-layer";
  hl.ariaHidden = "true";
  const ta = document.createElement("textarea");
  ta.className = "script";
  ta.name = "script";
  ta.ariaLabel = `Script for ${block.name}`;
  ta.placeholder = "Type or paste your script. Insert tags like [whispering] to direct the delivery.";
  ta.value = block.text;
  ta.disabled = state.rendering;
  ta.spellcheck = false;
  wrap.append(hl, ta);

  const foot = document.createElement("div");
  foot.className = "block-foot";
  const count = document.createElement("span");
  count.className = "char-count";
  foot.append(count);

  ta.addEventListener("input", () => {
    block.text = ta.value;
    block.error = false;
    syncHighlight(hl, ta);
    count.textContent = `${ta.value.length} characters`;
    onChange?.();
  });
  ta.addEventListener("scroll", () => {
    hl.scrollTop = ta.scrollTop;
    hl.scrollLeft = ta.scrollLeft;
  });
  ta.addEventListener("focus", () => {
    state.activeBlockId = block.id;
    document.dispatchEvent(new CustomEvent("activeblock", { detail: block.id }));
  });
  ta.addEventListener("paste", (e) => pasteSplit(e, block));

  syncHighlight(hl, ta);
  count.textContent = `${block.text.length} characters`;

  el.append(head, wrap, foot);
  return el;
}

function voiceChipEl(block) {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "voice-chip";
  chip.ariaHasPopup = "dialog";
  chip.ariaLabel = `Change voice: ${block.name}`;
  const av = avatarData(block.name);
  chip.innerHTML = `<span class="avatar" style="${av.style}" aria-hidden="true">${av.initial}</span>
    <span class="vc-name">${escapeHtml(block.name)}</span>`;
  chip.addEventListener("click", () => onPickVoice?.(block.id));
  chip.disabled = state.rendering;
  return chip;
}

function toolbarEl(block) {
  const bar = document.createElement("div");
  bar.className = "tag-toolbar";
  for (const tag of TOOLBAR_TAGS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tag-pill";
    b.textContent = `[${tag}]`;
    b.ariaLabel = `Insert tag [${tag}]`;
    b.title = tag;
    b.disabled = state.rendering;
    b.addEventListener("click", () => insertTag(block, tag));
    bar.append(b);
  }
  return bar;
}

function insertTag(block, tag) {
  const ta = document.querySelector(`.block[data-id="${block.id}"] textarea`);
  if (!ta) return;
  const pos = ta.selectionStart;
  const before = ta.value.slice(0, pos);
  const after = ta.value.slice(ta.selectionEnd);
  const pad = before && !/\s$/.test(before) ? " " : "";
  const insert = `${pad}[${tag}] `;
  ta.value = before + insert + after;
  block.text = ta.value;
  const caret = pos + insert.length;
  ta.focus();
  ta.setSelectionRange(caret, caret);
  const hl = ta.parentElement.querySelector(".highlight-layer");
  syncHighlight(hl, ta);
  onChange?.();
}

// Multi-paragraph paste: split on blank lines into one block per paragraph,
// all with the same speaker. Single-paragraph paste behaves normally.
function pasteSplit(e, block) {
  const text = e.clipboardData?.getData("text/plain");
  if (!text || !/\n\s*\n/.test(text)) return; // default paste
  e.preventDefault();
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length === 0) return;
  const ta = e.currentTarget;
  const pos = ta.selectionStart;
  const first = paragraphs[0];
  ta.setRangeText(first, pos, ta.selectionEnd, "end");
  block.text = ta.value;
  for (const p of paragraphs.slice(1)) {
    createBlock({ ...nextUnusedVoiceForClone(block) }, p);
  }
  renderBlocks();
  const hl = ta.parentElement?.querySelector(".highlight-layer");
  if (hl) syncHighlight(hl, ta);
  onChange?.();
}

// Continuation blocks keep the same speaker as the block they were pasted into.
function nextUnusedVoiceForClone(block) {
  return { profile_id: block.profile_id, name: block.name };
}

function syncHighlight(hl, ta) {
  const html = escapeHtml(ta.value).replace(tagRegex(), (m) => `<span class="hl-tag">${m}</span>`);
  // trailing newline needs a visible line to keep heights in sync
  hl.innerHTML = html + (html.endsWith("\n") ? "​" : "");
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Voice changed from the picker: update the block and re-render.
export function applyVoice(blockId, voice) {
  const block = getBlock(blockId);
  if (!block) return;
  block.profile_id = voice.profile_id;
  block.name = voice.name;
  renderBlocks();
}
