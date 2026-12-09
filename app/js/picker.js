// language: JavaScript, file: app/js/picker.js
// Voice picker modal: search + filters over the 94 voices, local preview
// playback, "Use" applies the voice to the calling block.
import { state } from "./state.js";
import { avatarData } from "./voices.js";
import { icons } from "./icons.js";

let audio = null;   // preview <audio>
let onPick = null;
let openBlockId = null;
let lastFocus = null;

const els = {};

export function initPicker() {
  els.backdrop = document.getElementById("picker-backdrop");
  els.modal = document.getElementById("picker");
  els.search = document.getElementById("picker-search");
  els.filters = document.getElementById("picker-filters");
  els.list = document.getElementById("picker-list");
  els.preview = document.getElementById("picker-preview");

  els.search.addEventListener("input", () => renderList());
  els.backdrop.addEventListener("click", (e) => {
    if (e.target === els.backdrop) closePicker();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !els.backdrop.classList.contains("modal-hidden")) closePicker();
  });
}

export function openPicker(blockId) {
  openBlockId = blockId;
  lastFocus = document.activeElement;
  els.backdrop.classList.remove("modal-hidden");
  els.search.value = "";
  renderFilters();
  renderList();
  els.search.focus();
}

export function onUse(cb) {
  onPick = cb;
}

function closePicker() {
  stopPreview();
  els.backdrop.classList.add("modal-hidden");
  els.preview.classList.add("preview-hidden");
  openBlockId = null;
  lastFocus?.focus?.();
}

function activeFilters() {
  const chips = [...els.filters.querySelectorAll(".filter-chip")];
  const on = new Set(chips.filter((c) => c.dataset.on === "1").map((c) => c.dataset.value));
  return { gender: [...on].filter((v) => v.startsWith("g:")).map((v) => v.slice(2)),
           use: [...on].filter((v) => v.startsWith("u:")).map((v) => v.slice(2)) };
}

function renderFilters() {
  const genders = [...new Set(state.voices.map((v) => v.gender))].filter(Boolean).sort();
  const uses = [...new Set(state.voices.map((v) => v.use_case))].filter(Boolean).sort();
  const chips = [
    ...genders.map((g) => ({ value: `g:${g}`, label: g })),
    ...uses.map((u) => ({ value: `u:${u}`, label: u })),
  ];
  els.filters.replaceChildren(...chips.map(({ value, label }) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "filter-chip";
    b.dataset.value = value;
    b.textContent = label;
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => {
      b.dataset.on = b.dataset.on === "1" ? "0" : "1";
      b.setAttribute("aria-pressed", b.dataset.on === "1");
      renderList();
    });
    return b;
  }));
}

function renderList() {
  const q = els.search.value.trim().toLowerCase();
  const { gender, use } = activeFilters();
  const filtered = state.voices.filter((v) => {
    if (gender.length && !gender.includes(v.gender)) return false;
    if (use.length && !use.includes(v.use_case)) return false;
    if (q && !(`${v.name} ${v.descriptive}`.toLowerCase().includes(q))) return false;
    return true;
  });

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "picker-empty";
    empty.textContent = "No voices match these filters.";
    els.list.replaceChildren(empty);
    return;
  }

  const current = state.blocks.find((b) => b.id === openBlockId);
  els.list.replaceChildren(...filtered.map((v) => rowEl(v, current)));
}

function rowEl(voice, current) {
  // div (not button) so the nested preview button stays valid HTML.
  const row = document.createElement("div");
  row.className = "voice-row";
  row.role = "option";
  row.tabIndex = 0;
  row.setAttribute("aria-selected", String(current?.profile_id === voice.profile_id));

  const av = avatarData(voice.name);
  const main = document.createElement("span");
  main.className = "vr-main";
  main.innerHTML = `<span class="vr-name">${escapeHtml(voice.name)}</span>
    <span class="vr-desc">${escapeHtml(voice.descriptive)}</span>`;
  const tag = document.createElement("span");
  tag.className = "vr-tag";
  tag.textContent = voice.use_case.replace(/_/g, " ");
  const play = document.createElement("button");
  play.type = "button";
  play.className = "vr-play";
  play.ariaLabel = `Preview ${voice.name}`;
  play.innerHTML = icons.play;

  play.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePreview(voice);
  });
  row.addEventListener("click", () => useVoice(voice));
  row.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      useVoice(voice);
    }
  });

  const avatar = document.createElement("span");
  avatar.className = "avatar";
  avatar.style.cssText = av.style;
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = av.initial;

  row.append(avatar, main, tag, play);
  return row;
}

function useVoice(voice) {
  if (openBlockId != null) {
    onPick?.(openBlockId, voice);
    closePicker();
  }
}

function togglePreview(voice) {
  if (audio && audio.dataset.folder === voice.folder) {
    if (audio.paused) audio.play();
    else stopPreview();
    return;
  }
  stopPreview();
  audio = new Audio(`/voice/${encodeURIComponent(voice.folder)}/preview.mp3`);
  audio.dataset.folder = voice.folder;
  els.preview.classList.remove("preview-hidden");
  els.preview.innerHTML = `${icons.speaker}<span class="pp-name">${escapeHtml(voice.name)}</span>
    <span class="pp-time" id="pp-time">0:00</span>`;
  audio.addEventListener("timeupdate", () => {
    const t = document.getElementById("pp-time");
    if (t) t.textContent = fmtTime(audio.currentTime);
  });
  audio.addEventListener("ended", stopPreview);
  audio.play().catch(() => {
    els.preview.innerHTML = `<span class="err">Preview unavailable</span>`;
  });
}

function stopPreview() {
  if (audio) {
    audio.pause();
    audio.src = "";
    audio = null;
  }
}

function fmtTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
