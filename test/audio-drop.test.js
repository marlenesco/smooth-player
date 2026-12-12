import assert from "node:assert/strict";
import test from "node:test";
import { readAudioDrop } from "../dist/audio-drop.js";

globalThis.window = { location: new URL("https://cdpn.io/preview/") };
const origin = "https://raw.githubusercontent.com";
const playlist = (text) => new File([text], "songs.m3u8");

test("CodePen can use the demo's GitHub origin, with exact origin matching", async () => {
  const { payload } = await readAudioDrop([playlist([
    "#EXTM3U", "#EXTINF:-1,Skipped", "https://other.invalid/file.mp3",
    "https://raw.githubusercontent.com.example.org/file.mp3",
    "https://raw.githubusercontent.com:8443/file.mp3",
    "https://user@raw.githubusercontent.com/file.mp3",
    "http://other.invalid/insecure.mp3", "data:audio/mpeg,opaque", "file:///local.mp3",
    "https://[", origin + "/demo/SoundHelix-Song-1.mp3",
    "#EXTINF:30,Second song", origin + "/demo/track.mp3",
  ].join("\r\n"))], [origin]);
  assert.equal(payload.kind, "playlist");
  assert.deepEqual(payload.tracks.map((t) => t.metadata.title), ["SoundHelix-Song-1", "Second song"]);
  assert.equal(payload.track.src, origin + "/demo/SoundHelix-Song-1.mp3");
});

test("relative and HTTPS sources remain usable with the default policy", async () => {
  const { payload } = await readAudioDrop([playlist("one.mp3\nhttps://media.example.org/bad%zz.mp3")]);
  assert.deepEqual(payload.tracks.map((t) => t.src), [
    "https://cdpn.io/preview/one.mp3", "https://media.example.org/bad%zz.mp3",
  ]);
  await assert.rejects(readAudioDrop([playlist("one.mp3")], []), /No playable/);
});

test("a local match takes precedence even with remote tracks disabled", async () => {
  const audio = new File(["audio"], "My Song.mp3", { type: "audio/mpeg" });
  const result = await readAudioDrop([playlist("my%20song.mp3?x=1\rMy Song.mp3"), audio], []);
  try {
    assert.equal(result.payload.tracks.length, 2);
    assert.equal(result.payload.track.type, "audio/mpeg");
    assert.equal(result.payload.tracks[1].src, result.payload.track.src);
    assert.equal(await (await fetch(result.payload.track.src)).text(), "audio");
  } finally {
    result.dispose();
  }
  await assert.rejects(fetch(result.payload.track.src));
});

test("plain audio drops keep filenames and ignore unrelated files", async () => {
  const result = await readAudioDrop([new File([], "readme.txt"), new File([], "track.ogg")]);
  try {
    assert.equal(result.payload.kind, "audio");
    assert.equal(result.payload.track.metadata.title, "track");
    assert.match(result.payload.track.src, /^blob:/);
  } finally {
    result.dispose();
  }
});

test("limits apply before reading oversized playlists and before accepting extra entries", async () => {
  const large = playlist("x".repeat(1024 * 1024 + 1));
  large.text = () => assert.fail("Oversized playlist should not be read");
  await assert.rejects(readAudioDrop([large]), /exceeds/);
  const items = "x.mp3\n".repeat(1000);
  assert.equal((await readAudioDrop([playlist(items)])).payload.tracks.length, 1000);
  await assert.rejects(readAudioDrop([playlist(items + "extra.mp3")]), /exceeds/);
  const audio = new File([], "track.wav");
  await assert.rejects(readAudioDrop(Array(1001).fill(audio)), /exceeds/);
  await assert.rejects(readAudioDrop(Array(1002).fill(audio)), /exceeds/);
});
