import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { modelMemoryGiB } from "./model-memory.mjs";

test("samples only the identified model process, never the proxy or multiple servers", async t => {
  const bin = await mkdtemp(join(tmpdir(), "td-memory-"));
  const env = process.env;
  t.after(async () => {
    process.env = env;
    await rm(bin, { recursive: true, force: true });
  });
  await writeFile(join(bin, "lsof"), '#!/bin/sh\necho "$LISTENER"\n', { mode: 0o700 });
  await writeFile(join(bin, "ps"), `#!/bin/sh
if [ "$1" = "-ax" ]; then echo "$TABLE"
elif [ "$3" = "22" ]; then echo "$SERVER"
else echo "Python gguf_guard.py llama-server --alias Qwen"
fi
`, { mode: 0o700 });
  const proxy = " 11 1 8000 /Applications/Python 3/Python";
  const server = " 22 11 33030144 /usr/local/bin/llama-server";
  process.env = { PATH: bin, LISTENER: "11", TABLE: proxy, SERVER: "llama-server -m /m/q.gguf --alias Qwen" };
  assert.equal(await modelMemoryGiB("8081", undefined, "Qwen"), undefined);
  process.env.TABLE += "\n" + server;
  assert.equal(await modelMemoryGiB("8081", undefined, "Qwen"), 31.5);
  assert.equal(await modelMemoryGiB("8081", undefined, "Other"), undefined);
  assert.equal(await modelMemoryGiB("8081", "q.gguf"), 31.5);
  assert.equal(await modelMemoryGiB("8081", "other.gguf"), undefined);
  process.env.TABLE += "\n 33 11 204800 llama-server";
  assert.equal(await modelMemoryGiB("8081", "q.gguf"), undefined);
  process.env.LISTENER = "11\n22";
  assert.equal(await modelMemoryGiB("8081", "q.gguf"), undefined);
  process.env.LISTENER = "22";
  assert.equal(await modelMemoryGiB("8081"), 31.5);
  process.env.SERVER = "llama-server --model=/Local Models/q 4.gguf --alias Qwen";
  assert.equal(await modelMemoryGiB("8081", "q 4.gguf"), 31.5);
  process.env.TABLE += "\n 44 1 524288 /usr/bin/python";
  process.env.TD_MODEL_PID = "44";
  assert.equal(await modelMemoryGiB(), 0.5);
  process.env.TD_MODEL_PID = "22oops";
  assert.equal(await modelMemoryGiB("8081"), undefined);
});
