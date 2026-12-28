import { readFile } from "node:fs/promises";
import { join } from "node:path";

export function args(model, prompt, dir) {
  return ["--model", model, "--output", "streaming", "--output-dir", join(dir, "vibe"), "-p", prompt];
}

function tokenCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export async function readUsage(dir, exitOk) {
  let report;
  try {
    report = JSON.parse(await readFile(join(dir, "vibe", "export.json"), "utf8"));
  } catch {
    return { complete: false, error: "Не удалось прочитать отчёт Vibe" };
  }
  const { usage, outcome, exit_code, steps, error, stop_reason } = report ?? {};
  const failed = outcome !== "finished" || exit_code !== 0 || error != null || stop_reason != null;
  // Vibe already counts cached input in input_tokens.
  const input = tokenCount(usage?.input_tokens);
  const output = tokenCount(usage?.output_tokens);
  const total = tokenCount(usage?.total_tokens);
  const complete = exitOk && !failed && input !== null && output !== null && total > 0 && total === input + output;
  return {
    input, output, total, complete,
    error: failed ? "Vibe не завершил прогон" : undefined,
    evidence: {
      source: "vibe export.json", outcome, exit_code, steps,
      usage: {
        input_tokens: input, output_tokens: output, total_tokens: total,
        cached_input_tokens: tokenCount(usage?.cached_input_tokens),
      },
    },
  };
}
