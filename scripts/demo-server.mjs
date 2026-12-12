import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const host = "127.0.0.1";
const port = Number(process.env.PORT || 4173);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".m3u8": "application/vnd.apple.mpegurl",
};

const demoPaths = new Set([
  "/examples/demo.html",
  "/examples/demo.js",
  "/examples/demo.css",
  "/examples/playlists.js",
  "/examples/playlist.m3u8",
  "/dist/smooth-player.css",
]);

function isDemoPath(pathname) {
  return demoPaths.has(pathname)
    || /^\/dist\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.js$/.test(pathname)
    || /^\/examples\/audio\/[\w -]+\.mp3$/.test(pathname);
}

const notFound = (res) => {
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("404 Not Found");
};

const parseRange = (rangeHeader, size) => {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match || size === 0) return null;

  const startRaw = match[1];
  const endRaw = match[2];

  let start = startRaw ? Number(startRaw) : NaN;
  let end = endRaw ? Number(endRaw) : NaN;

  if (Number.isNaN(start)) {
    const suffixLength = Number(endRaw);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return null;
    start = Math.max(size - suffixLength, 0);
    end = size - 1;
  } else if (Number.isNaN(end)) {
    end = size - 1;
  }

  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  if (start < 0 || end < start || start >= size) return null;

  end = Math.min(end, size - 1);
  return { start, end };
};

export function createDemoServer(directory = rootDir) {
  return createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" });
      res.end();
      return;
    }

    try {
      const url = new URL(req.url || "/", `http://${host}:${port}`);
      const pathname = url.pathname === "/" ? "/examples/demo.html" : decodeURIComponent(url.pathname);
      if (!isDemoPath(pathname)) return notFound(res);

      const filePath = path.join(directory, pathname);
      // Reject symlinks in both the file and its parent directories.
      if (await realpath(filePath) !== filePath) return notFound(res);
      const file = await stat(filePath);
      if (!file.isFile()) return notFound(res);

      const range = req.headers.range ? parseRange(req.headers.range, file.size) : null;
      if (req.headers.range && !range) {
        res.writeHead(416, { "Content-Range": `bytes */${file.size}` });
        res.end();
        return;
      }

      if (range) res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${file.size}`);
      res.writeHead(range ? 206 : 200, {
        "Content-Type": mimeTypes[path.extname(filePath)],
        "Content-Length": range ? range.end - range.start + 1 : file.size,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-cache",
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      await pipeline(createReadStream(filePath, range ?? {}), res);
    } catch {
      if (!res.headersSent) notFound(res);
      else res.destroy();
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = createDemoServer();
  server.listen(port, host, () => {
    const baseUrl = `http://${host}:${port}`;
    console.log(`Demo server running at ${baseUrl}`);
    console.log(`Demo page: ${baseUrl}/examples/demo.html`);
    console.log(`Demo page (debug): ${baseUrl}/examples/demo.html?debug=1`);
  });

  server.on("error", (error) => {
    if (error && typeof error === "object" && "code" in error && error.code === "EADDRINUSE") {
      console.error(`Port ${port} is already in use. Use another port, e.g. PORT=4174 npm run demo`);
      process.exit(1);
    }

    throw error;
  });
}
