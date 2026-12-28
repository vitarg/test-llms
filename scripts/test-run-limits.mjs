import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { agentRetries } from "./benchmark-retries.mjs";
import { currentBenchmark } from "./benchmark-version.mjs";

const runner = fileURLToPath(new URL("./run-tower-defense.mjs", import.meta.url));
const prompt = await readFile(new URL("../tower-defense-prompt-v1.md", import.meta.url), "utf8");
const posix = { skip: process.platform === "win32" };
const fastDeadline = `
  const schedule = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...args) => schedule(fn, ms === 10_800_000 ? 600 : ms, ...args);
`;

test("CLI retries must be consecutive, distinct, and for the same request", () => {
  for (const [cli, retry, progress] of [
    ["opencode", n => ({ type: "retry", sessionID: "a", messageID: "m" + n, attempt: n + 1 }), "step_finish"],
    ["codex", n => ({ type: "error", message: `Reconnecting... ${n}/5` }), "item.completed"],
    ["claude", n => ({ type: "system", subtype: "api_retry", attempt: n }), "assistant"],
    ["vibe", n => ({ type: "session_retry_updated", retrying: { callId: "a", retryAttempt: n } }), "model_attempt_finished"],
  ]) {
    const check = agentRetries(cli);
    const send = event => check(JSON.stringify(event));
    assert.equal(send(retry(1)), false, cli);
    assert.equal(send(retry(1)), false, cli);
    assert.equal(send({ type: progress }), false, cli);
    assert.equal(send(retry(2)), false, cli);
    assert.equal(send(retry(1)), false, cli);
    assert.equal(send({ type: "text", text: JSON.stringify(retry(2)) }), false, cli);
    assert.equal(send(retry(2)), true, cli);
  }
  const check = agentRetries("opencode");
  assert.equal(check('{"type":"retry","requestID":"A","attempt":1}'), false);
  assert.equal(check('{"type":"retry","requestID":"B","attempt":2}'), false);
  assert.equal(check('{"type":"retry","requestID":"B","attempt":3,"error":{"status":429}}'), false);
});

function crash(tokens) {
  return `2026-12-28 09:45:13,202 - omlx.scheduler - INFO - Reserved prefill capacity for ${tokens} tokens across 16 caches (+1.12GB)
Safety stop: Недостаточно доступной памяти для безопасной работы Nano.
Safety stop: Нет доступа к счётчикам памяти Nano.
Safety stop: Нет доступа к счётчикам памяти Nano.
Nano unloaded, swapout delta 0
Nano request stopped: Нет доступа к счётчикам памяти Nano.
`;
}

const fakeCli = `#!/usr/bin/env node
const fs = require("node:fs");
if (process.argv[2] === "--version") {
  console.log("fixture");
  process.exit(0);
}
process.once("SIGINT", () => {
  fs.writeFileSync("signal.txt", "SIGINT");
  if (!process.env.IGNORE_STOP) process.exit(0);
});
fs.writeFileSync("index.html", "partial game");
if (process.argv[2] === "exec") {
  console.log(JSON.stringify({type: "turn.completed", usage: {input_tokens: 10, output_tokens: 2}}));
} else {
  const tokens = {input: 10, output: 2, reasoning: 0, cache: {read: 0, write: 0}};
  console.log(JSON.stringify({type: "step_finish", part: {id: "step", tokens}}));
  JSON.parse(process.env.FIXTURE_WRITES).forEach((lines, index) => {
    setTimeout(() => fs.appendFileSync(process.env.FIXTURE_LOG, lines), index * 600);
  });
}
// Bound the lifetime of the detached CLI even if the runner fails.
setTimeout(() => {
  fs.writeFileSync("still-running.txt", "deadline missed");
  process.exit(2);
}, 8000);
`;

async function run(t, cli, monitor, extraEnv) {
  const temp = await mkdtemp(join(tmpdir(), "td-limits-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const work = join(temp, "work");
  await symlink(process.execPath, join(temp, "node"));
  await writeFile(join(temp, cli), fakeCli, { mode: 0o755 });
  const args = [];
  const env = { PATH: temp, ...extraEnv };
  if (monitor) {
    env.FIXTURE_LOG = join(temp, monitor.file);
    env.FIXTURE_WRITES = JSON.stringify(monitor.writes);
    await writeFile(env.FIXTURE_LOG, monitor.stale);
  } else {
    args.push("--import", "data:text/javascript," + encodeURIComponent(fastDeadline));
  }
  const result = spawnSync(process.execPath, [...args, runner, cli, "fixture", work], {
    cwd: temp, env, encoding: "utf8", timeout: 10_000, killSignal: "SIGKILL",
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stdout + result.stderr);
  const [folder] = await readdir(work);
  const read = name => readFile(join(work, folder, name), "utf8");
  const card = await read("result.md");
  assert.match(card, /учёт неполный — 12 всего \(10 входных, 2 выходных\)/, result.stderr || card);
  if (monitor) {
    const observed = await readFile(env.FIXTURE_LOG, "utf8");
    assert.ok(observed === monitor.stale + monitor.writes.join(""), "CLI stopped before the final sample or the log changed");
  }
  assert.equal(await read("prompt.md"), prompt);
  assert.equal(await read("game/index.html"), "partial game");
  assert.equal(await read("game/signal.txt"), "SIGINT");
  assert.ok(!(await readdir(join(work, folder, "game"))).includes("still-running.txt"));
  assert.equal(JSON.parse(await read("events.jsonl")).type, cli === "codex" ? "turn.completed" : "step_finish");
  return card;
}

test("the three-hour deadline stops a silent CLI and keeps its partial output", posix, async t => {
  const card = await run(t, "codex");
  assert.match(card, /лимит времени/i);
  assert.match(card, /3 ч/);
});

test("the runner enforces the deadline if the agent ignores the interrupt", posix, async t => {
  const card = await run(t, "codex", null, { IGNORE_STOP: "1" });
  assert.match(card, /лимит времени 3 ч/);
});

test("only two consecutive Nano failures on the same request stop the run", posix, async t => {
  const failure = crash(116101);
  const completed = "omlx.server - INFO - Chat completion: model=Nano, 10 tokens in 1.0s, prompt: 116101, finish_reason=tool_calls\n";
  const card = await run(t, "opencode", {
    file: "nano.log",
    stale: failure + failure,
    writes: [failure, completed + failure + crash(116102) + failure, failure],
  });
  assert.match(card, /2 аварийных перезапуска/i);
});

test("only fresh Nano measurements above 60 GiB with a valid server PID fail the run", posix, async t => {
  const sample = (sec, pid, gib) => `${sec}.0 42.07 12.17 54.24 682617 ${pid} ${gib} 0\n`;
  const pid = 2_000_000_000;
  const card = await run(t, "opencode", {
    file: "memory.tsv",
    stale: "sec free_GiB cache_GiB available_GiB swapouts server_pid metal_GiB metal_compressed_bytes\n"
      + sample(0, pid, 61),
    writes: [sample(1, 0, 65) + sample(2, 1, 64) + sample(3, pid, 60), sample(4, pid, 60.125)],
  });
  assert.match(card, /Провал — превышен лимит памяти/i);
  assert.match(card, /60 ГиБ/);
  assert.match(card, /60[.,]125/);
});

test("an already oversized server fails before receiving the prompt", posix, async t => {
  const temp = await mkdtemp(join(tmpdir(), "td-oversize-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await writeFile(join(temp, "ps"), '#!/bin/sh\necho " 99 1 63963136 model"\n', { mode: 0o755 });
  await writeFile(join(temp, "codex"), '#!/bin/sh\n[ "$1" = "--version" ] || echo yes > received\n', { mode: 0o755 });
  const work = join(temp, "work");
  const result = spawnSync(process.execPath, [runner, "codex", "fixture", work], {
    cwd: temp, env: { PATH: temp, TD_MODEL_PID: "99" }, encoding: "utf8", timeout: 5000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  const [folder] = await readdir(work);
  const dir = join(work, folder);
  assert.deepEqual(await readdir(join(dir, "game")), []);
  const card = await readFile(join(dir, "result.md"), "utf8");
  assert.ok(card.split("\n").includes(`| Версия бенчмарка | ${currentBenchmark} |`));
  assert.match(card, /Провал — превышен лимит памяти 60 ГиБ/);
  assert.match(card, /61 ГиБ · RSS/);
  assert.match(card, /Промпт не отправлен/);
});
