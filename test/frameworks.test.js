import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compile } from "svelte/compiler";
import { compileScript, parse } from "vue/compiler-sfc";

test("the Svelte wrapper compiles for the browser and the server", () => {
  const filename = "packages/svelte/src/SmoothAudioPlayer.svelte";
  const source = readFileSync(filename, "utf8");
  for (const generate of ["client", "server"]) {
    const { js } = compile(source, { filename, generate });
    assert.match(js.code, /smooth-player/);
  }
});

test("the Vue wrapper compiles its script and template", () => {
  const filename = "packages/vue/src/SmoothAudioPlayer.vue";
  const { descriptor, errors } = parse(readFileSync(filename, "utf8"), { filename });
  assert.deepEqual(errors, []);
  const { content } = compileScript(descriptor, { id: "smooth-player", inlineTemplate: true });
  assert.match(content, /mountPlayerUI/);
  assert.match(content, /section/);
});
