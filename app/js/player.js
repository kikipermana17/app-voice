// language: JavaScript, file: app/js/player.js
// Bottom player: play/pause, scrub, skip 10s, download, collapse.
import { icons } from "./icons.js";

const els = {};
let audio = null;
let url = null;

export function initPlayer() {
  els.root = document.getElementById("player");
  els.title = document.getElementById("player-title");
  els.play = document.getElementById("pl-play");
  els.back = document.getElementById("pl-back");
  els.fwd = document.getElementById("pl-fwd");
  els.scrub = document.getElementById("pl-scrub");
  els.cur = document.getElementById("pl-cur");
  els.dur = document.getElementById("pl-dur");
  els.dl = document.getElementById("pl-download");
  els.collapse = document.getElementById("pl-collapse");

  els.play.innerHTML = icons.play;
  els.back.innerHTML = icons.rewind;
  els.fwd.innerHTML = icons.forward;
  els.dl.innerHTML = icons.download;
  els.collapse.innerHTML = icons.chevron;

  els.play.addEventListener("click", toggle);
  els.back.addEventListener("click", () => (audio.currentTime = Math.max(0, audio.currentTime - 10)));
  els.fwd.addEventListener("click", () => (audio.currentTime = Math.min(audio.duration, audio.currentTime + 10)));
  els.collapse.addEventListener("click", () => els.root.classList.toggle("collapsed"));
  els.scrub.addEventListener("input", () => {
    if (audio && audio.duration) audio.currentTime = (els.scrub.value / 1000) * audio.duration;
  });
}

export function showPlayer(wavBuffer, title) {
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(new Blob([wavBuffer], { type: "audio/wav" }));
  if (audio) audio.pause();
  audio = new Audio(url);
  audio.addEventListener("timeupdate", () => {
    els.cur.textContent = fmtTime(audio.currentTime);
    if (audio.duration) els.scrub.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
  });
  audio.addEventListener("loadedmetadata", () => {
    els.dur.textContent = fmtTime(audio.duration);
  });
  els.title.textContent = title;
  els.dl.href = url;
  els.root.classList.remove("player-hidden", "collapsed");
  els.play.innerHTML = icons.play;
  els.play.ariaLabel = "Play";
  audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
}

function toggle() {
  if (!audio) return;
  if (audio.paused) audio.play().then(() => setPlaying(true));
  else {
    audio.pause();
    setPlaying(false);
  }
}

function setPlaying(playing) {
  els.play.innerHTML = playing ? icons.pause : icons.play;
  els.play.ariaLabel = playing ? "Pause" : "Play";
}

function fmtTime(s) {
  if (!Number.isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}
