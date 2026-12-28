import { spawn, spawnSync } from "node:child_process";
import {
  closeSync, createReadStream, mkdirSync, mkdtempSync, openSync, readFileSync,
  renameSync, writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import * as claude from "./benchmark-claude.mjs";
import * as codex from "./benchmark-codex.mjs";
import * as opencode from "./benchmark-opencode.mjs";
import { currentBenchmark } from "./benchmark-version.mjs";
import * as vibe from "./benchmark-vibe.mjs";
import { localModelSettings } from "./local-model-settings.mjs";
import { runLimits, timeLimit, timeReason } from "./run-limits.mjs";
import { duration, timeRange } from "./run-time.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const adapters = new Map(Object.entries({ claude, codex, opencode, vibe }));
const help = "node scripts/run-tower-defense.mjs <codex|opencode|claude|vibe> <model> [runs-directory]";
const requiredContext = 131072;

function contextMismatch(local, cli) {
  if (!local) return;
  const profile = cli === "vibe" ? "Vibe" : "OpenCode";
  for (const [source, limit] of [[`в профиле ${profile}`, local.profileContext], ["на сервере", local.context]]) {
    if (limit != null && limit !== requiredContext) {
      return `Контекст ${source} — ${limit} токенов, требуется ${requiredContext}.`;
    }
  }
}

function runAgent(cli, args, cwd, out, err, limits) {
  return new Promise((resolveExit) => {
    const group = process.platform !== "win32";
    const child = spawn(cli, args, { cwd, detached: group, stdio: ["ignore", out, err] });
    let launchError;
    let interrupted;
    let reason;
    let killTimer;
    function signalChild(signal) {
      if (!child.pid) return;
      try {
        process.kill(group ? -child.pid : child.pid, signal);
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
    }
    function stop(signal, cause) {
      if (interrupted) return;
      interrupted = signal;
      reason = cause;
      signalChild(signal);
      killTimer = setTimeout(() => signalChild("SIGKILL"), 5000);
    }
    const expires = Date.now() + timeLimit;
    const deadline = setTimeout(() => stop("SIGINT", timeReason), timeLimit);
    const monitor = setInterval(() => {
      if (interrupted) return;
      limits.sample();
      const cause = Date.now() >= expires ? timeReason : limits.poll();
      if (cause) stop("SIGINT", cause);
    }, 250);
    const forward = signal => stop(signal);
    process.on("SIGINT", forward);
    process.on("SIGTERM", forward);
    child.on("error", (error) => { launchError = error.message; });
    child.once("close", (code, signal) => {
      clearTimeout(deadline);
      clearInterval(monitor);
      clearTimeout(killTimer);
      if (interrupted && group) signalChild("SIGKILL");
      process.off("SIGINT", forward);
      process.off("SIGTERM", forward);
      resolveExit({ code, signal: interrupted || signal, launchError, reason });
    });
  });
}

async function readMeter(adapter, path, exitOk, cwd) {
  const meter = adapter.createMeter();
  const lines = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  let unreadable = false;
  for await (const line of lines) {
    if (!line.trim()) continue;
    try {
      meter.event(JSON.parse(line));
    } catch {
      unreadable = true;
    }
  }
  const usage = await meter.result(exitOk, { cwd });
  if (unreadable) usage.complete = false;
  return usage;
}

function writeCard(dir, template, fields) {
  const rows = template.split("\n").filter(line =>
    !Object.keys(fields).some(key => fields[key] == null && line.includes(`<!-- run:${key} -->`))
  ).join("\n").replace(/<!-- run:(\w+) -->/g, (_, key) => {
    if (!(key in fields)) throw new Error(`Неизвестное поле карточки: ${key}`);
    return String(fields[key]).replaceAll("|", "\\|").replace(/[\r\n]+/g, " ");
  });
  const temporary = join(dir, "result.md.tmp");
  writeFileSync(temporary, `# ${fields.run}\n\n${rows}\n\n[Игра](game/) · [Промпт](prompt.md) · ${fields.source}\n`);
  renameSync(temporary, join(dir, "result.md"));
}

async function main() {
  const [cli, model, directory, ...extra] = process.argv.slice(2);
  if (cli === "--help") return console.log(help);
  if (!adapters.has(cli) || !model?.trim() || extra.length) throw new Error(help);

  const prompt = readFileSync(join(root, "tower-defense-prompt-v1.md"), "utf8");
  const protocol = readFileSync(join(root, `tower-defense-protocol-${currentBenchmark}.md`), "utf8");
  const template = protocol.match(/^\| Прогон \| Результат \|\n(?:\|[^\n]*\|\n?)+/m)?.[0].trimEnd();
  if (!template) throw new Error("В протоколе отсутствует шаблон карточки");
  const parent = resolve(directory ?? join(dirname(root), `${basename(root)}-runs`));
  mkdirSync(parent, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(":", "-");
  const slug = model.replace(/[^\w.-]+/g, "-").slice(0, 60);
  const dir = mkdtempSync(join(parent, `${stamp}-${cli}-${slug}-`));
  const game = join(dir, "game");
  mkdirSync(game);
  writeFileSync(join(dir, "prompt.md"), prompt);
  const version = spawnSync(cli, ["--version"], { cwd: game, encoding: "utf8", timeout: 10000 });
  const local = await localModelSettings(cli, model, game);
  const fields = {
    run: model,
    benchmark: currentBenchmark,
    cli: `${cli} · ${version.stdout?.trim() || "версия неизвестна"}`,
    clock: timeRange(new Date()), status: "Идёт прогон", duration: null, tokens: null,
    source: "[Журнал](events.jsonl)",
    hardware: null, quantization: null, context: null, reasoning: null, memory: null, ...local,
  };
  let mismatch = contextMismatch(local, cli);
  if (local && !local.context) fields.context = "нет данных (лимит не проверен)";
  if (mismatch) {
    fields.status = `Не запущен. ${mismatch}`;
    fields.source = "Промпт не отправлен.";
  }
  writeCard(dir, template, fields);
  console.log(`Карточка: ${join(dir, "result.md")}`);
  if (mismatch) throw new Error(fields.status);
  if (local && !local.context) {
    console.warn(`Контекст сервера не проверен. Требуется ${requiredContext} токенов. Повторная проверка после прогона.`);
  }
  const adapter = adapters.get(cli);
  const args = adapter.args(model, prompt, dir);
  const eventsPath = join(dir, "events.jsonl");
  const out = openSync(eventsPath, "wx", 0o600);
  const err = openSync(join(dir, "stderr.log"), "wx", 0o600);
  const limits = runLimits(cli, parent, eventsPath, local);
  await limits.sample();
  const started = new Date();
  let exit;
  let ended;
  try {
    const reason = limits.poll();
    if (reason) {
      fields.status = reason;
      fields.source = "Промпт не отправлен.";
      fields.memory = limits.memory;
      writeCard(dir, template, fields);
      throw new Error(reason);
    }
    exit = await runAgent(cli, args, game, out, err, limits);
    ended = new Date();
    exit.reason ??= await limits.finish();
  } finally {
    limits.close();
    closeSync(out);
    closeSync(err);
  }
  const elapsed = duration(ended - started);
  fields.memory = limits.memory;
  if (fields.memory?.startsWith("нет данных")) console.warn("Лимит памяти модели не удалось проверить.");
  if (local && (!local.context || local.quantization === "нет данных")) {
    const loaded = await localModelSettings(cli, model, game);
    if (loaded?.context) fields.context = loaded.context;
    if (loaded && local.quantization === "нет данных") fields.quantization = loaded.quantization;
    mismatch = contextMismatch(loaded, cli);
  }
  const exitOk = exit.code === 0 && !exit.signal && !exit.launchError && !exit.reason;
  const ok = exitOk && !mismatch;
  let stopReason = exit.reason || exit.launchError || exit.signal || `код выхода ${exit.code}`;
  if (mismatch) stopReason = `Прогон не засчитан. ${mismatch}` + (exitOk ? "" : ` ${stopReason}`);
  fields.clock = timeRange(started, ended);
  fields.duration = elapsed;
  fields.status = ok ? "Завершён" : stopReason;
  fields.tokens = "обработка журнала";
  writeCard(dir, template, fields);
  let usage;
  try {
    usage = adapter.readUsage
      ? await adapter.readUsage(dir, exitOk)
      : await readMeter(adapter, eventsPath, exitOk, game);
  } catch (error) {
    fields.source += ` · Ошибка чтения статистики: ${error.message}`;
    usage = { complete: false };
    process.exitCode = 1;
  }
  if (usage.evidence) {
    writeFileSync(join(dir, "usage-source.json"), JSON.stringify(usage.evidence, null, 2) + "\n");
    fields.source += " · [usage-source.json](usage-source.json)";
  }
  const reason = usage.error ? `${stopReason} · ${usage.error}` : stopReason;
  fields.status = ok && !usage.error ? "Завершён" : reason;
  const counts = [usage.input, usage.output, usage.total];
  const [input, output, total] = counts.map(n => n == null ? "нет данных" : n.toLocaleString("ru-RU"));
  const breakdown = `${total} всего (${input} входных, ${output} выходных)`;
  if (exitOk && usage.complete) {
    fields.tokens = breakdown;
  } else if (counts.some(n => n != null)) {
    fields.tokens = `учёт неполный — ${breakdown}`;
  } else {
    fields.tokens = "нет данных";
  }
  writeCard(dir, template, fields);
  console.log(`Время: ${elapsed}. Токены: ${fields.tokens}. Остановка: ${reason}`);
  if (!ok || usage.error) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
