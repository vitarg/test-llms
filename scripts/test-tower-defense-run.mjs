import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createMeter as claudeMeter } from "./benchmark-claude.mjs";

const runner = fileURLToPath(new URL("./run-tower-defense.mjs", import.meta.url));
const prompt = await readFile(new URL("../tower-defense-prompt-v1.md", import.meta.url), "utf8");

// Only this temporary executable receives the benchmark prompt.
const fakeCodex = `#!/usr/bin/env node
const fs = require("node:fs");
if (process.argv.includes("--version")) {
  console.log("codex-cli fixture");
  process.exit(0);
}
require("node:assert/strict").deepEqual(fs.readdirSync("."), []);
fs.writeFileSync("received.txt", process.argv.at(-1));
const emit = record => console.log(JSON.stringify(record));
emit({type: "turn.started"});
if (process.env.BENCHMARK_TEST_MODE === "interrupt") {
  setInterval(() => {}, 1000);
  process.kill(process.ppid, "SIGINT");
} else if (process.env.BENCHMARK_TEST_MODE === "failure") {
  emit({type: "turn.failed", error: {message: "fixture failure"}});
  process.exitCode = 1;
} else {
  const done = (input, output) => emit({
    type: "turn.completed",
    usage: {input_tokens: input, output_tokens: output, cached_input_tokens: 70},
  });
  done(100, 8);
  emit({type: "turn.started"});
  setTimeout(() => done(210, 14), 1100);
}
`;

const fakeOpenCode = `#!/usr/bin/env node
const tokens = {input: 10, output: 2, reasoning: 3, cache: {read: 4, write: 1}};
const emit = record => console.log(JSON.stringify(record));
if (process.argv.includes("--version")) console.log("opencode fixture");
else if (process.argv.includes("api")) {
  if (process.env.BENCHMARK_TEST_MODE === "offline") process.exit(1);
  const path = process.argv.at(-1);
  const session = {id: "ses_a", tokens, outcome: "succeeded"};
  if (path === "/api/session/ses_a") emit({data: session});
  else if (path.includes("parentID=ses_a")) emit({data: [{...session, id: "ses_b", parentID: "ses_a"}]});
  else emit({data: []});
} else emit({type: "step_finish", sessionID: "ses_a", part: {id: "prt_1", tokens}});
`;

test("records elapsed time and final token totals, retaining a separate failed attempt", {
  skip: process.platform === "win32" && "The mock CLI uses a POSIX shebang",
}, async t => {
  const temp = await mkdtemp(join(tmpdir(), "td-benchmark-test-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const bin = join(temp, "bin");
  const runs = join(temp, "runs");
  await mkdir(bin);
  await writeFile(join(bin, "codex"), fakeCodex, { mode: 0o755 });
  await writeFile(join(bin, "opencode"), fakeOpenCode, { mode: 0o755 });

  function run(mode = "success", cli = "codex") {
    const result = spawnSync(process.execPath, [runner, cli, "fixture", runs], {
      cwd: temp,
      env: {
        ...process.env,
        PATH: bin + delimiter + process.env.PATH,
        BENCHMARK_TEST_MODE: mode,
      },
      encoding: "utf8",
      timeout: 15_000,
    });
    assert.ifError(result.error);
    return result;
  }

  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const folders = await readdir(runs);
  assert.equal(folders.length, 1);
  const firstDir = join(runs, folders[0]);
  assert.equal(await readFile(join(firstDir, "prompt.md"), "utf8"), prompt);
  assert.equal((await readFile(join(firstDir, "game/received.txt"), "utf8")).trimEnd(), prompt.trimEnd());
  const card = await readFile(join(firstDir, "result.md"), "utf8");
  assert.match(card, /210\D+14\D+224\b/);
  const elapsed = card.split("\n").find(line => /длительность/i.test(line));
  assert.ok(elapsed, "missing elapsed time");
  assert.ok(Number(elapsed.match(/\d+(?:[.,]\d+)?/)?.[0].replace(",", ".")) >= 1);

  const second = run("failure");
  assert.notEqual(second.status, 0, second.stdout);
  const allFolders = await readdir(runs);
  assert.equal(allFolders.length, 2);
  const nextDir = join(runs, allFolders.find(name => name !== folders[0]));
  const failedCard = await readFile(join(nextDir, "result.md"), "utf8");
  assert.match(failedCard, /ошибк|fixture failure|код\D+1/i);
  assert.match(failedCard, /нет данных/i);
  assert.equal(await readFile(join(firstDir, "result.md"), "utf8"), card);

  const interrupted = run("interrupt");
  assert.notEqual(interrupted.status, 0);
  const afterInterrupt = await readdir(runs);
  assert.equal(afterInterrupt.length, 3);
  const interruptedDir = join(runs, afterInterrupt.find(name => !allFolders.includes(name)));
  assert.match(await readFile(join(interruptedDir, "result.md"), "utf8"), /SIGINT/);

  const openCode = run("success", "opencode");
  assert.equal(openCode.status, 0, openCode.stderr);
  const afterOpenCode = await readdir(runs);
  const latest = afterOpenCode.find(name => !afterInterrupt.includes(name));
  const openCodeCard = await readFile(join(runs, latest, "result.md"), "utf8");
  assert.match(openCodeCard, /30\D+10\D+40\b/); // Parent and child, with cache and reasoning.
  assert.doesNotMatch(openCodeCard, /учёт неполный/);

  const offline = run("offline", "opencode");
  assert.equal(offline.status, 0, offline.stderr);
  const partial = (await readdir(runs)).find(name => !afterOpenCode.includes(name));
  const partialCard = await readFile(join(runs, partial, "result.md"), "utf8");
  assert.match(partialCard, /учёт неполный[^\n]*15\D+5\D+20\b/);
});

test("Claude counts cached input and all models once", () => {
  const meter = claudeMeter();
  meter.event({ type: "result", subtype: "success", modelUsage: {
    primary: { inputTokens: 10, cacheReadInputTokens: 8, cacheCreationInputTokens: 1, outputTokens: 3 },
    secondary: { inputTokens: 6, cacheReadInputTokens: 4, cacheCreationInputTokens: 2, outputTokens: 7 },
  } });
  const { input, output, total, complete } = meter.result(true);
  assert.deepEqual([input, output, total, complete], [31, 10, 41, true]);
});

