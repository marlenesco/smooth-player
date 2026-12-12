import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { playlists } from "./playlists.js";

const tracks = playlists.flatMap((playlist) => playlist.tracks);
const audioDir = new URL("./audio/", import.meta.url);

test("the demo streams each repository MP3 once from a pinned GitHub commit", () => {
  const files = readdirSync(audioDir).filter((name) => name.endsWith(".mp3"));
  const names = tracks.map(({ src }) => {
    assert.match(src, /^https:\/\/raw\.githubusercontent\.com\/marlenesco\/smooth-player\/[a-f0-9]{40}\/examples\/audio\/[^/]+\.mp3$/);
    return new URL(src).pathname.split("/").pop();
  });
  assert.ok(files.length > 0);
  assert.deepEqual(names.sort(), files.sort());
});

test("the M3U8 sample lists the same tracks in playback order", () => {
  const content = readFileSync(new URL("./playlist.m3u8", import.meta.url), "utf8");
  const lines = content.trim().split(/\r?\n/);
  assert.equal(lines.shift(), "#EXTM3U");
  assert.deepEqual(lines.filter((line) => !line.startsWith("#")), tracks.map(({ src }) => src));
});

test("GitHub serves audio ranges to CodePen previews", {
  skip: process.env.CHECK_DEMO_CDN !== "1",
}, async () => {
  for (const { src } of tracks) {
    const response = await fetch(src, {
      headers: { Origin: "https://cdpn.io", Range: "bytes=0-1023" },
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(response.status, 206, src);
    assert.equal(response.headers.get("access-control-allow-origin"), "*", src);
    assert.match(response.headers.get("content-type"), /^audio\/mpeg\b/, src);
    assert.match(response.headers.get("content-range"), /^bytes 0-1023\/\d+$/, src);
    assert.equal((await response.arrayBuffer()).byteLength, 1024, src);
  }
});
