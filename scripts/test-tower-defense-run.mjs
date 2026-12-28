import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createMeter as claudeMeter } from "./benchmark-claude.mjs";
import { currentBenchmark } from "./benchmark-version.mjs";
import { duration, timeRange } from "./run-time.mjs";

const runner = fileURLToPath(new URL("./run-tower-defense.mjs", import.meta.url));
const prompt = await readFile(new URL("../tower-defense-prompt-v1.md", import.meta.url), "utf8");
const versionRow = `| Версия бенчмарка | ${currentBenchmark} |`;

test("formats duration and shows the second Moscow date across midnight", () => {
  assert.equal(duration(1601461), "26 мин 41 с");
  assert.equal(duration(8682395), "2 ч 24 мин 42 с");
  assert.equal(duration(59999), "1 мин");
  assert.equal(duration(12), "< 1 с");
  assert.match(timeRange(new Date("2026-12-04T20:38Z"), new Date("2026-12-04T23:02Z")), /4 дек.*23:38 — 5 дек.*02:02 МСК/);
});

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
else if (process.argv.includes("debug")) console.log(process.env.FIXTURE_CONFIG || "[]");
else if (process.argv.includes("api")) {
  if (process.env.BENCHMARK_TEST_MODE === "offline") process.exit(1);
  const path = process.argv.at(-1);
  const session = {id: "ses_a", tokens, outcome: "succeeded"};
  if (path === "/api/session/ses_a") emit({data: session});
  else if (path.includes("parentID=ses_a")) emit({data: [{...session, id: "ses_b", parentID: "ses_a"}]});
  else emit({data: []});
} else {
  require("node:fs").writeFileSync("received.txt", process.argv.at(-1));
  emit({type: "step_finish", sessionID: "ses_a", part: {id: "prt_1", tokens}});
}
`;

const fakeVibe = `#!/usr/bin/env node
const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");
if (process.argv.includes("--version")) {
  console.log("vibe 3.2.9");
  process.exit(0);
}
const args = process.argv.slice(2);
const dir = args[5];
assert.ok(path.isAbsolute(dir));
assert.deepEqual(args.slice(0, -1), ["--model", "fixture", "--output", "streaming", "--output-dir", dir, "-p"]);
fs.writeFileSync("received.txt", args.at(-1));
fs.mkdirSync(dir);
fs.writeFileSync(path.join(dir, "export.json"), JSON.stringify({
  outcome: "finished", exit_code: 0, steps: 2, stop_reason: null,
  error: process.env.BENCHMARK_TEST_MODE === "failure" ? "private failure" : null,
  usage: {input_tokens: 250, output_tokens: 74, cached_input_tokens: 50, total_tokens: 324},
  config: {private: true}, journal_dir: "/private/path",
}));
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
  assert.ok(card.split("\n").includes(versionRow));
  assert.match(card, /224 всего \(210 входных, 14 выходных\)/);
  assert.doesNotMatch(card, /Квантизация весов/);
  const elapsed = card.split("\n").find(line => /длительность/i.test(line));
  assert.ok(elapsed, "missing elapsed time");
  assert.ok(Number(elapsed.match(/\d+(?:[.,]\d+)?/)?.[0].replace(",", ".")) >= 1);

  const second = run("failure");
  assert.notEqual(second.status, 0, second.stdout);
  const allFolders = await readdir(runs);
  assert.equal(allFolders.length, 2);
  const nextDir = join(runs, allFolders.find(name => name !== folders[0]));
  const failedCard = await readFile(join(nextDir, "result.md"), "utf8");
  assert.ok(failedCard.split("\n").includes(versionRow));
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
  assert.match(openCodeCard, /40 всего \(30 входных, 10 выходных\)/); // Parent and child, with cache and reasoning.
  assert.doesNotMatch(openCodeCard, /учёт неполный/);

  const offline = run("offline", "opencode");
  assert.equal(offline.status, 0, offline.stderr);
  const partial = (await readdir(runs)).find(name => !afterOpenCode.includes(name));
  const partialCard = await readFile(join(runs, partial, "result.md"), "utf8");
  assert.match(partialCard, /учёт неполный — 20 всего \(15 входных, 5 выходных\)/);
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

test("Vibe checks both context limits and uses the final export even on a reported failure", {
  skip: process.platform === "win32",
}, async t => {
  const temp = await mkdtemp(join(tmpdir(), "td-vibe-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await writeFile(join(temp, "vibe"), fakeVibe, { mode: 0o755 });
  let context;
  const server = createServer((req, res) => {
    const model = { id: "fixture", meta: { n_ctx: context, ftype: "fixture 4-bit" } };
    res.end(JSON.stringify(req.url === "/v1/models" ? { data: [model] } : {}));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  for (const mode of ["success", "failure", "profile", "server"]) {
    context = mode === "server" ? 65536 : 131072;
    const runs = join(temp, mode);
    const run = promisify(execFile)(process.execPath, [runner, "vibe", "fixture", runs], {
      env: {
        ...process.env, PATH: temp + delimiter + process.env.PATH, BENCHMARK_TEST_MODE: mode,
        VIBE_API_BASE: `http://127.0.0.1:${server.address().port}/v1`, VIBE_THINKING: "max",
        VIBE_CONTEXT_LENGTH: mode === "profile" ? "32768" : "131072",
      },
    });
    if (mode === "success") await run;
    else await assert.rejects(run, { code: 1 });
    const [folder] = await readdir(runs);
    const dir = join(runs, folder);
    const card = await readFile(join(dir, "result.md"), "utf8");
    assert.ok(card.split("\n").includes(versionRow));
    if (mode === "profile" || mode === "server") {
      assert.match(card, mode === "profile" ? /в профиле Vibe — 32768/ : /на сервере — 65536/);
      assert.deepEqual(await readdir(join(dir, "game")), []);
      continue;
    }
    assert.equal(await readFile(join(dir, "game/received.txt"), "utf8"), prompt);
    assert.match(card, /fixture 4-bit/);
    assert.match(card, /thinking max/);
    assert.match(card, /токенах \| 131072/);
    assert.match(card, /324 всего \(250 входных, 74 выходных\)/);
    const evidence = await readFile(join(dir, "usage-source.json"), "utf8");
    assert.equal(JSON.parse(evidence).usage.cached_input_tokens, 50);
    assert.doesNotMatch(evidence, /private|config|journal_dir/);
    if (mode === "failure") {
      assert.match(card, /учёт неполный/);
      assert.doesNotMatch(card, /Завершён/);
    } else {
      assert.match(card, /Завершён/);
      assert.doesNotMatch(card, /учёт неполный/);
    }
  }
});

test("local cards capture the selected weights, host, runtime context and requested reasoning", {
  skip: process.platform === "win32",
}, async t => {
  const temp = await mkdtemp(join(tmpdir(), "td-settings-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await writeFile(join(temp, "opencode"), fakeOpenCode, { mode: 0o755 });
  let alias = "served-name";
  const server = createServer((req, res) => {
    res.end(JSON.stringify(req.url === "/props" ? {
      model_alias: alias, model_path: "/private/weights/demo-UD-Q4_K_XL.gguf",
      default_generation_settings: { n_ctx: 131072, params: { reasoning_budget_tokens: 512 } },
    } : {}));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const provider = {
    settings: { baseURL: `http://127.0.0.1:${server.address().port}/v1` },
    models: { demo: {
      modelID: "served-name", limit: { context: 131072 },
      variants: [{ id: "high", body: { reasoning_budget_tokens: 2048 } }],
    } },
  };
  for (const match of [true, false]) {
    if (!match) alias = "different-model";
    const runs = join(temp, String(match));
    const { stderr } = await promisify(execFile)(process.execPath, [runner, "opencode", "local/demo#high", runs], {
      env: { ...process.env, PATH: temp + delimiter + process.env.PATH,
        FIXTURE_CONFIG: JSON.stringify([{ info: { providers: { local: provider } } }]) },
    });
    const [folder] = await readdir(runs);
    const card = await readFile(join(runs, folder, "result.md"), "utf8");
    assert.match(card, /CPU × \d+, RAM/);
    assert.match(card, /профиль high, бюджет профиля 2048/);
    assert.doesNotMatch(card, /\/private\/weights/);
    if (match) {
      assert.match(card, /UD-Q4_K_XL/);
      assert.match(card, /токенах \| 131072/);
      assert.match(card, /бюджет сервера по умолчанию 512/);
    } else {
      assert.match(card, /Квантизация весов \| нет данных/);
      assert.match(card, /токенах \| нет данных \(лимит не проверен\)/);
      assert.match(stderr, /Контекст сервера не проверен/);
    }
  }
});

test("local context is checked before sending the prompt and after a delayed model load", {
  skip: process.platform === "win32",
}, async t => {
  const temp = await mkdtemp(join(tmpdir(), "td-context-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await writeFile(join(temp, "opencode"), fakeOpenCode, { mode: 0o755 });
  let contexts;
  const server = createServer((req, res) => {
    const context = req.url === "/api/ps" && contexts.shift();
    res.end(JSON.stringify(context ? { models: [{ name: "demo", context_length: context }] } : {}));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  for (const [name, profile, limits, failure] of [
    ["profile", 32768, [131072], /в профиле OpenCode — 32768/],
    ["server", 131072, [262144], /на сервере — 262144/],
    ["loaded", 131072, [null, 131072]],
    ["late", 131072, [null, 65536], /на сервере — 65536/],
  ]) {
    contexts = [...limits];
    const runs = join(temp, name);
    const local = {
      settings: { baseURL: `http://127.0.0.1:${server.address().port}/v1` },
      models: { demo: { limit: { context: profile } } },
    };
    const run = promisify(execFile)(process.execPath, [runner, "opencode", "local/demo", runs], {
      env: { ...process.env, PATH: temp + delimiter + process.env.PATH,
        FIXTURE_CONFIG: JSON.stringify([{ info: { providers: { local } } }]) },
    });
    if (failure) await assert.rejects(run, { code: 1 });
    else await run;
    const [folder] = await readdir(runs);
    const dir = join(runs, folder);
    const card = await readFile(join(dir, "result.md"), "utf8");
    if (failure) {
      assert.match(card, failure);
      assert.match(card, /требуется 131072/);
    }
    if (limits[0] != null) {
      assert.match(card, /Не запущен/);
      assert.doesNotMatch(card, /events.jsonl/);
      assert.deepEqual(await readdir(join(dir, "game")), []);
    } else {
      assert.match(card, failure ? /Прогон не засчитан/ : /Завершён/);
      assert.ok(card.includes(`токенах | ${limits[1]} |`));
      assert.match(card, /40 всего/);
    }
  }
});

