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

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const adapters = new Map(Object.entries({ claude, codex, opencode }));
const help = "node scripts/run-tower-defense.mjs <codex|opencode|claude> <model> [runs-directory]";

function runAgent(cli, args, cwd, out, err) {
  return new Promise((resolveExit) => {
    const group = process.platform !== "win32";
    const child = spawn(cli, args, { cwd, detached: group, stdio: ["ignore", out, err] });
    let launchError;
    let interrupted;
    let killTimer;
    function signalChild(signal) {
      if (!child.pid) return;
      try {
        process.kill(group ? -child.pid : child.pid, signal);
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
    }
    function stop(signal) {
      interrupted = signal;
      signalChild(signal);
      killTimer ??= setTimeout(() => signalChild("SIGKILL"), 5000);
    }
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    child.on("error", (error) => { launchError = error.message; });
    child.once("close", (code, signal) => {
      clearTimeout(killTimer);
      process.off("SIGINT", stop);
      process.off("SIGTERM", stop);
      resolveExit({ code, signal: interrupted || signal, launchError });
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
  const rows = template.replace(/<!-- run:(\w+) -->/g, (_, key) => {
    if (!(key in fields)) throw new Error(`Неизвестное поле карточки: ${key}`);
    return String(fields[key]).replaceAll("|", "\\|").replace(/[\r\n]+/g, " ");
  });
  const temporary = join(dir, "result.md.tmp");
  writeFileSync(temporary, `# Карточка прогона Tower Defense\n\n${rows}\n`);
  renameSync(temporary, join(dir, "result.md"));
}

async function main() {
  const [cli, model, directory, ...extra] = process.argv.slice(2);
  if (cli === "--help") return console.log(help);
  if (!adapters.has(cli) || !model?.trim() || extra.length) throw new Error(help);

  const prompt = readFileSync(join(root, "tower-defense-prompt-v1.md"), "utf8");
  const protocol = readFileSync(join(root, "tower-defense-protocol-v1.md"), "utf8");
  const template = protocol.match(/^\| Что записать \| Значение \|\n(?:\|[^\n]*\|\n?)+/m)?.[0].trimEnd();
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
  const fields = {
    run: `${model} · ${basename(dir)}`,
    cli: `${cli} · ${version.stdout?.trim() || "версия неизвестна"}`,
    clock: "ожидание", duration: "идёт прогон", tokens: "ожидание",
    source: "[events.jsonl](events.jsonl)", folder: "[game/](game/)",
  };
  writeCard(dir, template, fields);
  console.log(`Карточка: ${join(dir, "result.md")}`);
  const adapter = adapters.get(cli);
  const args = adapter.args(model, prompt);
  const eventsPath = join(dir, "events.jsonl");
  const out = openSync(eventsPath, "wx", 0o600);
  const err = openSync(join(dir, "stderr.log"), "wx", 0o600);
  const started = new Date();
  const start = performance.now();
  let exit;
  try {
    exit = await runAgent(cli, args, game, out, err);
  } finally {
    closeSync(out);
    closeSync(err);
  }
  const seconds = ((performance.now() - start) / 1000).toFixed(3);
  const ended = new Date();
  const ok = exit.code === 0 && !exit.signal && !exit.launchError;
  const stopReason = exit.launchError || exit.signal || `код выхода ${exit.code}`;
  fields.clock = `${started.toISOString()} / ${ended.toISOString()}`;
  fields.duration = `${seconds} с / ${stopReason}`;
  fields.tokens = "обработка журнала";
  writeCard(dir, template, fields);
  let usage;
  try {
    usage = await readMeter(adapter, eventsPath, ok, game);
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
  fields.duration = `${seconds} с / ${reason}`;
  const counts = [usage.input, usage.output, usage.total];
  if (usage.complete) {
    fields.tokens = counts.join(" / ");
  } else if (counts.some(n => n != null)) {
    fields.tokens = `учёт неполный, зарегистрировано: ${counts.map(n => n ?? "нет данных").join(" / ")}`;
  } else {
    fields.tokens = "нет данных";
  }
  writeCard(dir, template, fields);
  console.log(`Время: ${seconds} с. Токены (вход / выход / всего): ${fields.tokens}. Остановка: ${reason}`);
  if (!ok || usage.error) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
