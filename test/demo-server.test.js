import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { createDemoServer } from "../scripts/demo-server.mjs";

let directory;
let server;
let base;

before(async () => {
  directory = await realpath(await mkdtemp(join(tmpdir(), "smooth-player-test-")));
  await mkdir(join(directory, "examples/audio"), { recursive: true });
  await mkdir(join(directory, "dist"));
  await writeFile(join(directory, "examples/demo.html"), "demo");
  await writeFile(join(directory, "examples/audio/track.mp3"), "0123456789");
  await writeFile(join(directory, "package.json"), "{}");
  await symlink("../package.json", join(directory, "dist/link.js"));
  server = createDemoServer(directory);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (directory) await rm(directory, { recursive: true, force: true });
});

test("only demo files are served, with method and MIME restrictions", async () => {
  const page = await fetch(base + "/?debug=1");
  assert.equal(await page.text(), "demo");
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");
  const head = await fetch(base + "/examples/audio/track.mp3", { method: "HEAD" });
  assert.equal(head.headers.get("content-type"), "audio/mpeg");
  assert.equal(head.headers.get("content-length"), "10");
  assert.equal(await head.text(), "");
  const post = await fetch(base, { method: "POST" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET, HEAD");
  for (const path of ["/package.json", "/dist/link.js", "/dist/.hidden.js", "/dist/missing.js", "/%ZZ"]) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
});

test("byte ranges allow seeking, clamp the end and reject invalid requests", async () => {
  for (const [range, expected] of [["2-4", "234"], ["-2", "89"], ["7-", "789"], ["8-15", "89"]]) {
    const response = await fetch(base + "/examples/audio/track.mp3", { headers: { Range: "bytes=" + range } });
    assert.equal(response.status, 206);
    assert.equal(await response.text(), expected);
  }
  for (const range of ["10-", "3-1", "-0", "0-2,4-6"]) {
    const response = await fetch(base + "/examples/audio/track.mp3", { headers: { Range: "bytes=" + range } });
    assert.equal(response.status, 416);
    assert.equal(response.headers.get("content-range"), "bytes */10");
  }
});
