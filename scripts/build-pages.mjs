import { execFileSync } from "node:child_process";
import { access, cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { catalogPath, renderCatalog } from "./render-catalog.mjs";
import { benchmarkVersions } from "./benchmark-version.mjs";
import { sumCounters } from "./benchmark-opencode.mjs";
import { duration, timeRange } from "./run-time.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pages = join(root, "pages");
const output = join(root, "pages-dist");
const runs = JSON.parse(await readFile(join(pages, "runs.json"), "utf8"));
const template = await readFile(join(pages, "index.html"), "utf8");

function isChildPath(path, folder) {
  return typeof path === "string" && path.startsWith(folder + "/")
    && path.split("/").every(part => /^[\w.-]+$/.test(part) && part !== "." && part !== "..");
}

const slugs = new Set(["media", "en", ...benchmarkVersions]);
for (const run of runs) {
  if (typeof run.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(run.slug) || slugs.has(run.slug)) {
    throw new Error(`Invalid or duplicate catalog slug: ${run.slug}`);
  }
  slugs.add(run.slug);
  if (run.execution !== "local") throw new Error(`The catalog accepts local runs only: ${run.slug}`);
  if (!Number.isFinite(Date.parse(run.startedAt))
    || ![run.title, run.model].every(value => typeof value === "string" && value.trim())) {
    throw new Error(`Missing model, game title or start date: ${run.slug}`);
  }
  if ([run.durationSeconds, run.totalTokens].some(n => n !== null && (!Number.isFinite(n) || n < 0))) {
    throw new Error(`Invalid metrics for ${run.slug}. Use null for unknown values.`);
  }
  if (run.minimumTokens != null && (run.totalTokens !== null || !Number.isSafeInteger(run.minimumTokens) || run.minimumTokens < 0)) {
    throw new Error(`A partial token count for ${run.slug} requires a nonnegative integer and totalTokens: null.`);
  }
  if (!isChildPath(run.runDir, "tower-defense-runs") || ![null, "vite", "dist", "static"].includes(run.publish)) {
    throw new Error(`Invalid run directory or publication mode: ${run.slug}`);
  }
  if (run.launchError != null && (!run.publish || typeof run.launchError !== "string" || !run.launchError.trim())) {
    throw new Error(`A launch error for ${run.slug} requires a published build and a description.`);
  }
  if (run.failureReason != null && (run.publish || typeof run.failureReason !== "string" || !run.failureReason.trim())) {
    throw new Error(`A failed run without a build requires publish: null and a reason: ${run.slug}`);
  }
  run.report = await readFile(join(root, run.runDir, "result.md"), "utf8");
  run.benchmarkVersion = run.report.match(/^\| Версия бенчмарка \| (v\d+) \|$/m)?.[1];
  if (!benchmarkVersions.includes(run.benchmarkVersion)) {
    throw new Error(`Missing or unknown benchmark version in ${run.runDir}/result.md`);
  }
  if (run.preview != null) {
    if (!isChildPath(run.preview, "media")) throw new Error(`Invalid preview path: ${run.preview}`);
    await access(join(pages, run.preview));
  }
}

async function englishRun(run) {
  const translated = { ...run, hardware: run.hardware?.replaceAll("ГиБ", "GiB") };
  for (const field of ["title", "alt", "effort", "launchError", "failureReason", "previewNote", "hardware"]) {
    if (run.en?.[field]) translated[field] = run.en[field];
  }
  const file = join(pages, "reports", "en", run.slug + ".md");
  let report;
  try {
    report = await readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return { ...translated, reportLang: "ru" };
    throw error;
  }
  const format = (n, digits = 2) => Number.isFinite(n)
    ? n.toLocaleString("en-US", { maximumFractionDigits: digits }) : "Unknown";
  const start = new Date(run.startedAt);
  const elapsed = Number.isFinite(run.durationSeconds) ? run.durationSeconds * 1000 : null;
  const values = {
    benchmarkVersion: run.benchmarkVersion,
    when: timeRange(start, elapsed === null ? null : new Date(start.getTime() + elapsed), "en"),
    duration: elapsed === null ? "Unknown" : duration(elapsed, "en"),
    tokens: format(run.totalTokens ?? run.minimumTokens),
    weightsGB: Number.isFinite(run.weightBytes) ? format(run.weightBytes / 1e9) : "Unknown",
    parametersB: format(run.parametersB),
    activeParametersB: format(run.activeParametersB),
    quantization: run.quantization ?? "Unknown",
  };
  if (/{{(?:input|output)Tokens}}/.test(report)) {
    const usage = JSON.parse(await readFile(join(root, run.runDir, "usage-source.json"), "utf8"));
    const counts = sumCounters(usage.sessions.map(session => session.tokens));
    values.inputTokens = format(counts.input);
    values.outputTokens = format(counts.output);
  }
  translated.report = report.replace(/{{(\w+)}}/g, (_, key) => {
    if (!Object.hasOwn(values, key)) throw new Error(`Unknown report field ${key} in ${file}`);
    return values[key];
  });
  return translated;
}

async function publishGame(run, destination) {
  const game = join(root, run.runDir, "game");
  if (run.publish === "dist" || run.publish === "static") {
    const source = run.publish === "static" ? game : join(game, "dist");
    await access(join(source, "index.html"));
    await cp(source, destination, { recursive: true, filter: path => !["node_modules", ".git", ".DS_Store"].includes(basename(path)) });
    return;
  }
  const scratch = await mkdtemp(join(tmpdir(), "td-vite-"));
  try {
    await cp(game, scratch, { recursive: true, filter: path => !["node_modules", "dist"].includes(basename(path)) });
    const options = { cwd: scratch, stdio: "inherit" };
    execFileSync("npm", ["ci", "--no-audit", "--no-fund"], options);
    execFileSync("npm", ["run", "build", "--", "--base", "./"], options);
    await access(join(scratch, "dist", "index.html"));
    await cp(join(scratch, "dist"), destination, { recursive: true });
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

// Keep the previous preview available if any game fails to build.
const staging = await mkdtemp(join(root, ".pages-build-"));
try {
  for (const file of ["styles.css", "catalog.js", "media"]) {
    await cp(join(pages, file), join(staging, file), { recursive: true });
  }
  const english = await Promise.all(runs.map(englishRun));
  for (const [lang, localized] of [["ru", runs], ["en", english]]) {
    for (const version of benchmarkVersions) {
      const directory = join(staging, catalogPath(lang, version));
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, "index.html"), renderCatalog(template, localized, lang, version));
    }
  }
  for (const run of runs) {
    if (run.publish !== null) await publishGame(run, join(staging, run.slug));
  }
  await rm(output, { recursive: true, force: true });
  await rename(staging, output);
} finally {
  await rm(staging, { recursive: true, force: true });
}
