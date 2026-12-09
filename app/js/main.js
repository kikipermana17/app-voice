// language: JavaScript, file: app/js/main.js
// Bootstrap: load voices, first block, wire editor + picker + player + generate.
import { state, createBlock } from "./state.js";
import { loadVoices } from "./voices.js";
import { initEditor, renderBlocks, applyVoice } from "./editor.js";
import { initPicker, openPicker, onUse } from "./picker.js";
import { initPlayer, showPlayer } from "./player.js";
import { renderAll } from "./render.js";
import { backendHealthy } from "./api.js";

const genBtn = document.getElementById("generate");
const statusEl = document.getElementById("render-status");
const charEl = document.getElementById("char-count");
const speedInput = document.getElementById("speed");
const speedOut = document.getElementById("speed-out");
const gapInput = document.getElementById("gap");
const gapOut = document.getElementById("gap-out");
const panelVoice = document.getElementById("panel-voice");
const results = new Map(); // job key -> ArrayBuffer; survives failed renders

initPicker();
initPlayer();
onUse((blockId, voice) => applyVoice(blockId, voice));

initEditor({
  pickVoice: (blockId) => openPicker(blockId),
  change: () => {
    charEl.textContent = `${state.blocks.reduce((n, b) => n + b.text.length, 0)} characters`;
    renderPanelVoice();
  },
});

document.addEventListener("activeblock", renderPanelVoice);

speedInput.addEventListener("input", () => {
  state.speed = Number(speedInput.value);
  speedOut.value = Number(speedInput.value).toFixed(2);
});
gapInput.addEventListener("input", () => {
  state.gapMs = Number(gapInput.value);
  gapOut.value = `${gapInput.value} ms`;
});

genBtn.addEventListener("click", generate);

async function generate() {
  if (state.rendering) return;
  state.rendering = true;
  genBtn.disabled = true;
  renderBlocks();
  try {
    const buffer = await renderAll({
      blocks: state.blocks,
      speed: state.speed,
      gapMs: state.gapMs,
      results,
      onProgress: (done, total, job, phase) => {
        if (phase === "concat") {
          statusEl.innerHTML = `<span class="spinner"></span>Assembling final audio…`;
          genBtn.textContent = "Assembling…";
        } else if (job) {
          statusEl.innerHTML = `<span class="spinner"></span>Rendering ${done}/${total} — ${escapeHtml(job.label)}`;
          genBtn.textContent = `Rendering ${done}/${total}…`;
        }
      },
    });
    statusEl.textContent = `Done — ${results.size} segments rendered.`;
    genBtn.textContent = "Regenerate speech";
    showPlayer(buffer, firstWords(state.blocks[0]?.text || "Speech"));
  } catch (err) {
    const job = err.job;
    statusEl.innerHTML = job
      ? `<span class="err">Segment failed: ${escapeHtml(job.label)} — ${escapeHtml(err.message)}</span>
         <button id="retry" class="btn btn-dashed" type="button" style="margin-left:8px;padding:2px 12px">Retry</button>`
      : `<span class="err">${escapeHtml(err.message)}</span>`;
    genBtn.textContent = "Generate speech";
    if (job) {
      document.getElementById("retry").addEventListener("click", generate);
    }
  } finally {
    state.rendering = false;
    genBtn.disabled = false;
    renderBlocks();
  }
}

function renderPanelVoice() {
  const block = state.blocks.find((b) => b.id === state.activeBlockId) || state.blocks[0];
  panelVoice.textContent = block ? block.name : "—";
}

function firstWords(text) {
  const clean = text.replace(/\[[^\]]*\]/g, " ").trim();
  return clean.slice(0, 60) || "Speech";
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// ── boot ──
(async () => {
  const dot = document.getElementById("backend-dot");
  const status = document.getElementById("backend-status");
  backendHealthy().then((ok) => {
    dot.className = ok ? "dot dot-on" : "dot dot-off";
    status.textContent = ok ? "Connected · VoxCPM2" : "Backend offline";
    status.className = ok ? "" : "status-off";
  });

  try {
    state.voices = await loadVoices();
    createBlock(state.voices[0]);
    state.activeBlockId = state.blocks[0].id;
    renderBlocks();
  } catch (err) {
    statusEl.innerHTML = `<span class="err">Failed to load voices: ${escapeHtml(err.message)}</span>`;
  }
})();
