import assert from "node:assert/strict";
import test from "node:test";
import { decodeDuration } from "../dist/audio-duration.js";
import { SmoothPlayer } from "../dist/index.js";

const url = "https://media.example.org/track.mp3";
const limit = 16 * 1024 * 1024;

test("duration fallback caps declared and streamed bytes before decoding", async (t) => {
  const decodeAudioData = t.mock.fn();
  const responses = [
    new Response(null, { status: 204 }),
    new Response("no", { status: 404 }),
    new Response("small", { headers: { "Content-Length": String(limit + 1) } }),
    new Response(""),
    new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(limit));
        controller.enqueue(new Uint8Array(1));
        controller.close();
      },
    }), { headers: { "Content-Length": "1" } }),
  ];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  while (responses.length) {
    assert.equal(await decodeDuration({ decodeAudioData }, url, new AbortController().signal), null);
  }
  assert.equal(decodeAudioData.mock.callCount(), 0);
});

test("valid bytes are decoded once and obsolete or invalid results are discarded", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("song"));
  const request = new AbortController();
  const context = {
    async decodeAudioData(data) {
      assert.equal(new TextDecoder().decode(data), "song");
      return { duration: 123 };
    },
  };
  assert.equal(await decodeDuration(context, url, request.signal), 123);
  context.decodeAudioData = async () => ({ duration: Infinity });
  assert.equal(await decodeDuration(context, url, request.signal), null);
  context.decodeAudioData = async () => {
    request.abort();
    return { duration: 123 };
  };
  assert.equal(await decodeDuration(context, url, request.signal), null);
});

test("the player waits for metadata and cancels outstanding requests on track changes and teardown", (t) => {
  globalThis.window = {};
  globalThis.AudioContext = class {
    createMediaElementSource() { return { connect() {} }; }
    createAnalyser() { return { connect() {} }; }
    close() {}
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.AudioContext;
  });
  const signals = [];
  t.mock.method(globalThis, "fetch", (_, { signal }) => {
    signals.push(signal);
    return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  });
  const audio = Object.assign(new EventTarget(), {
    readyState: 0, duration: NaN, load() {}, pause() {}, removeAttribute() {},
  });
  const player = new SmoothPlayer({ audio, playlist: [{ id: "one", src: url }] });
  try {
    assert.equal(signals.length, 0);
    audio.readyState = 1;
    audio.dispatchEvent(new Event("loadedmetadata"));
    audio.dispatchEvent(new Event("loadeddata"));
    assert.equal(signals.length, 1);
    player.loadTrack({ id: "two", src: "second.mp3" });
    assert.ok(signals[0].aborted);
    audio.duration = 100;
    audio.dispatchEvent(new Event("durationchange"));
    assert.ok(signals[1].aborted);
    assert.equal(player.getDuration(), 100);
    audio.duration = NaN;
    player.loadTrack({ id: "three", src: "third.mp3" });
    assert.equal(signals.length, 3);
  } finally {
    player.destroy();
  }
  assert.ok(signals[2].aborted);
});
