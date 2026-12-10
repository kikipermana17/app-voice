// language: JavaScript, file: app/js/main.js
// Bootstrap: load voices, first block, wire editor + picker + player + generate
// + history (IndexedDB) + seed.
import { state, createBlock, restoreBlocks } from "./state.js";
import { loadVoices } from "./voices.js";
import { initEditor, renderBlocks, applyVoice } from "./editor.js";
import { initPicker, openPicker, onUse } from "./picker.js";
import { initPlayer, showPlayer } from "./player.js";
import { renderAll } from "./render.js";
import { backendStatus } from "./api.js";
import { ENGINES, DEFAULT_ENGINE, engineOf } from "../config/engines.js";
import { saveGeneration, listHistory, getGeneration, getAudio, deleteGeneration, fmtRelative } from "./history.js";
import { icons } from "./icons.js";
import { escapeHtml } from "./util.js";

const genBtn = document.getElementById("generate");
const statusEl = document.getElementById("render-status");
const charEl = document.getElementById("char-count");
const speedInput = document.getElementById("speed");
const speedOut = document.getElementById("speed-out");
const modelSelect = document.getElementById("model");
const stabilityInput = document.getElementById("stability");
const stabilityOut = document.getElementById("stability-out");
const similarityInput = document.getElementById("similarity");
const similarityOut = document.getElementById("similarity-out");
const gapInput = document.getElementById("gap");
const gapOut = document.getElementById("gap-out");
const seedInput = document.getElementById("seed");
const panelVoice = document.getElementById("panel-voice");
const tabSettings = document.getElementById("tab-settings");
const tabHistory = document.getElementById("tab-history");
const panelBody = document.querySelector(".panel-body");
const historyBody = document.getElementById("history-body");
const historyList = document.getElementById("history-list");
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

// Engine dropdown: options from the catalog, sliders disabled for engines
// without knob support (sending them would be a 400, letting them move
// would be a lie).
for (const engine of Object.values(ENGINES)) {
  const opt = document.createElement("option");
  opt.value = engine.id;
  opt.textContent = engine.label;
  modelSelect.append(opt);
}
modelSelect.value = state.model;
function syncKnobUi() {
  const knobs = engineOf(state.model).knobs;
  stabilityInput.disabled = !knobs;
  similarityInput.disabled = !knobs;
  const why = " — not supported by this engine";
  stabilityInput.title = (knobs ? "Higher = more consistent delivery (VoxCPM2 guidance scale)" : "Stability" + why);
  similarityInput.title = (knobs ? "Higher = closer match to the reference voice (VoxCPM2 unmasking steps)" : "Similarity" + why);
}
modelSelect.addEventListener("change", () => {
  state.model = modelSelect.value;
  syncKnobUi();
});
syncKnobUi();
speedInput.addEventListener("input", () => {
  state.speed = Number(speedInput.value);
  speedOut.value = Number(speedInput.value).toFixed(2);
});
stabilityInput.addEventListener("input", () => {
  state.settings.stability = Number(stabilityInput.value);
  stabilityOut.value = stabilityInput.value;
});
similarityInput.addEventListener("input", () => {
  state.settings.similarity = Number(similarityInput.value);
  similarityOut.value = similarityInput.value;
});
gapInput.addEventListener("input", () => {
  state.gapMs = Number(gapInput.value);
  gapOut.value = `${gapInput.value} ms`;
});
seedInput.addEventListener("input", () => {
  const n = Number(seedInput.value);
  // clamp to the backend's 0..2^32-1 field range so a bad entry never
  // reaches a 422 on every segment
  state.seed = Number.isFinite(n) ? Math.min(Math.max(Math.floor(n), 0), 4294967295) : 42;
});

tabSettings.addEventListener("click", () => setTab("settings"));
tabHistory.addEventListener("click", () => { setTab("history"); renderHistoryList(); });

function setTab(tab) {
  const settings = tab === "settings";
  tabSettings.classList.toggle("tab-active", settings);
  tabSettings.setAttribute("aria-selected", String(settings));
  tabHistory.classList.toggle("tab-active", !settings);
  tabHistory.setAttribute("aria-selected", String(!settings));
  panelBody.classList.toggle("history-hidden", !settings);
  historyBody.classList.toggle("history-hidden", settings);
}

genBtn.addEventListener("click", generate);

let lastTotal = 0;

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
      seed: state.seed,
      model: state.model,
      settings: state.settings,
      results,
      onProgress: (done, total, job, phase) => {
        lastTotal = total;
        if (phase === "concat") {
          statusEl.innerHTML = `<span class="spinner"></span>Assembling final audio…`;
          genBtn.textContent = "Assembling…";
        } else if (job) {
          const cached = job.cached ? " (cached)" : "";
          statusEl.innerHTML = `<span class="spinner"></span>Rendering ${done}/${total} — ${escapeHtml(job.label)}${cached}`;
          genBtn.textContent = `Rendering ${done}/${total}…`;
        }
      },
    });
    statusEl.textContent = `Done — ${lastTotal} segments.`;
    genBtn.textContent = "Regenerate speech";
    const title = firstWords(state.blocks[0]?.text || "Speech");
    showPlayer(buffer, title);
    saveGeneration({
      title,
      model: state.model,
      blocks: state.blocks.map(({ profile_id, name, text }) => ({ profile_id, name, text })),
      speed: state.speed,
      gapMs: state.gapMs,
      seed: state.seed,
      settings: { ...state.settings },
      audioBlob: buffer,
    })
      .then(renderHistoryList)
      .catch((err) => console.warn("history save failed:", err?.message));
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

async function renderHistoryList() {
  try {
    const all = (await listHistory()).sort((a, b) => b.createdAt - a.createdAt);
    if (all.length === 0) {
      historyList.replaceChildren(emptyRow("No generations yet."));
      return;
    }
    historyList.replaceChildren(...all.map((g) => historyRowEl(g)));
  } catch (err) {
    historyList.replaceChildren(emptyRow(`History unavailable: ${err?.message || err}`));
  }
}

function emptyRow(text) {
  const el = document.createElement("div");
  el.className = "history-empty";
  el.textContent = text;
  return el;
}

function historyRowEl(g) {
  // div (not button) so the nested delete button stays valid HTML — same
  // pattern as the voice picker rows.
  const row = document.createElement("div");
  row.className = "history-row";
  row.tabIndex = 0;
  row.role = "button";
  row.ariaLabel = `Restore generation: ${g.title}`;

  const main = document.createElement("span");
  main.className = "hr-main";
  main.innerHTML = `<span class="hr-title">${escapeHtml(g.title)}</span>
    <span class="hr-time">${fmtRelative(g.createdAt)} · ${g.blocks?.length || 1} block${g.blocks?.length === 1 ? "" : "s"}</span>`;

  const del = document.createElement("button");
  del.type = "button";
  del.className = "hr-del";
  del.ariaLabel = `Delete generation: ${g.title}`;
  del.innerHTML = icons.close;
  del.addEventListener("click", async (e) => {
    e.stopPropagation();
    await deleteGeneration(g.id);
    renderHistoryList();
  });

  row.append(main, del);
  row.addEventListener("click", () => restoreGeneration(g.id));
  row.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      restoreGeneration(g.id);
    }
  });
  return row;
}

async function restoreGeneration(id) {
  const g = await getGeneration(id);
  if (!g || !Array.isArray(g.blocks) || g.blocks.length === 0) return renderHistoryList();
  restoreBlocks(g.blocks);
  state.speed = g.speed;
  state.gapMs = g.gapMs;
  state.seed = g.seed;
  state.model = g.model ?? DEFAULT_ENGINE;
  state.settings = {
    stability: g.settings?.stability ?? 50,
    similarity: g.settings?.similarity ?? 50,
  };
  modelSelect.value = state.model;
  syncKnobUi();
  speedInput.value = String(g.speed);
  speedOut.value = g.speed.toFixed(2);
  gapInput.value = String(g.gapMs);
  gapOut.value = `${g.gapMs} ms`;
  seedInput.value = String(g.seed);
  stabilityInput.value = String(state.settings.stability);
  stabilityOut.value = String(state.settings.stability);
  similarityInput.value = String(state.settings.similarity);
  similarityOut.value = String(state.settings.similarity);
  renderBlocks();
  const blob = await getAudio(id);
  if (blob) showPlayer(blob, g.title);
  setTab("settings");
}

function renderPanelVoice() {
  const block = state.blocks.find((b) => b.id === state.activeBlockId) || state.blocks[0];
  panelVoice.textContent = block ? block.name : "—";
}

function firstWords(text) {
  const clean = text.replace(/\[[^\]]*\]/g, " ").trim();
  return clean.slice(0, 60) || "Speech";
}

// ── boot ──
(async () => {
  const dot = document.getElementById("backend-dot");
  const status = document.getElementById("backend-status");
  backendStatus().then((st) => {
    const ok = st === "ok";
    dot.className = ok ? "dot dot-on" : "dot dot-off";
    status.textContent = ok
      ? "Connected · VoxCPM2"
      : st === "nokey"
        ? "API key required — reopen app URL with &key="
        : "Backend offline";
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
