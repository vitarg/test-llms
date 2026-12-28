import { closeSync, existsSync, fstatSync, openSync, readSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { agentRetries, nanoRetries } from "./benchmark-retries.mjs";
import { modelMemoryGiB } from "./model-memory.mjs";
import { duration } from "./run-time.mjs";

export const timeLimit = 3 * 60 * 60 * 1000;
export const timeReason = `Остановлен — лимит времени ${duration(timeLimit)}`;
const memoryLimit = 60;
const retryReason = "Остановлен — 2 аварийных перезапуска одного запроса подряд";

// The CLI keeps writing directly to disk, even during shutdown. Read only new
// complete lines, without buffering a whole log or replaying a previous run.
function follow(path, visit) {
  const fd = openSync(path, "r");
  let offset = fstatSync(fd).size;
  const decoder = new StringDecoder();
  const buffer = Buffer.alloc(65536);
  let fragment = "";
  return {
    poll() {
      const end = fstatSync(fd).size;
      while (offset < end) {
        const n = readSync(fd, buffer, 0, Math.min(end - offset, buffer.length), offset);
        if (!n) break;
        offset += n;
        const lines = (fragment + decoder.write(buffer.subarray(0, n))).split("\n");
        fragment = lines.pop();
        for (const line of lines) if (visit(line)) return true;
      }
      return false;
    },
    close() { closeSync(fd); },
  };
}

export function runLimits(cli, parent, events, local) {
  // The isolated Nano supervisors keep both logs next to work/.
  const base = basename(parent) === "work" ? dirname(parent) : parent;
  const nano = process.env.TD_NANO_LOG || join(base, "nano.log");
  const memory = process.env.TD_MEMORY_TSV || join(base, "memory.tsv");
  const retries = [follow(events, agentRetries(cli))];
  if (existsSync(nano)) retries.push(follow(nano, nanoRetries()));

  let peak;
  function record(value) {
    if (Number.isFinite(value) && value > 0) peak = Math.max(peak ?? 0, value);
  }
  const samples = !process.env.TD_MODEL_PID && existsSync(memory) ? follow(memory, line => {
    const fields = line.trim().split(/\s+/);
    const pid = Number(fields[5]);
    if (fields.length === 8 && Number.isInteger(pid) && pid > 1) record(Number(fields[6]));
  }) : undefined;
  const measureProcess = !samples && (local?.port || process.env.TD_MODEL_PID);
  let nextSample = 0;
  let pending;
  return {
    poll() {
      samples?.poll();
      if (peak > memoryLimit) return `Провал — превышен лимит памяти ${memoryLimit} ГиБ`;
      if (retries.some(log => log.poll())) return retryReason;
    },
    sample() {
      if (measureProcess && !pending && Date.now() >= nextSample) {
        nextSample = Date.now() + 1000;
        pending = modelMemoryGiB(local?.port, local?.weights, local?.modelID)
          .then(record).finally(() => { pending = undefined; });
      }
      return pending;
    },
    async finish() {
      // Include in-flight measurements and the last lines even on a fast exit.
      await pending;
      return this.poll();
    },
    get memory() {
      if (peak == null) return local || samples || measureProcess ? "нет данных (лимит не проверен)" : null;
      const gib = peak.toLocaleString("ru-RU", { maximumFractionDigits: 3, roundingMode: "ceil" });
      return `${gib} ГиБ · ${samples ? "Metal" : "RSS"}`;
    },
    close() {
      samples?.close();
      for (const log of retries) log.close();
    },
  };
}
