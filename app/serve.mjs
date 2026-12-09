// language: JavaScript, file: app/serve.mjs, runtime: Node >= 18
// Static server for the app: serves the repo root so /app/, /voice/<folder>/
// preview.mp3, /scripts/voice-map.json and /voices-narration-v4.json are all
// reachable from one origin (http://localhost:3930). No dependencies.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const PORT = 3930;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    let p = decodeURIComponent(url.pathname);
    if (p === "/") p = "/app/index.html";
    if (p === "/favicon.ico") {
      res.writeHead(204);
      return res.end();
    }
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT)) throw new Error("forbidden");
    const data = await readFile(file);
    res.writeHead(200, {
      "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-cache",
    });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`app serving ${ROOT} at http://localhost:${PORT}`);
});
