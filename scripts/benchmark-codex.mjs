export function args(model, prompt) {
  return [
    "exec", "--json", "--ephemeral", "--skip-git-repo-check", "--ignore-rules",
    "--sandbox", "workspace-write", "-c", 'approval_policy="never"',
    "-c", "sandbox_workspace_write.network_access=true",
    "--disable", "memories", "--disable", "multi_agent", "--disable", "multi_agent_v2",
    "--disable", "image_generation", "--model", model, "--", prompt,
  ];
}

function tokenCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function createMeter() {
  let usage;
  let finished = false;
  let error;

  return {
    event(record) {
      switch (record?.type) {
        case "turn.started":
          finished = false;
          break;
        case "error":
          error = record.message || "Ошибка Codex";
          break;
        case "turn.failed":
          finished = false;
          error = record.error?.message || error || "Codex прервал ход";
          break;
        case "turn.completed":
          // Thread-wide snapshot, including cached input and reasoning output.
          usage = record.usage;
          finished = true;
          error = undefined;
          break;
      }
    },
    result(exitOk) {
      let input = tokenCount(usage?.input_tokens);
      let output = tokenCount(usage?.output_tokens);
      // Codex also emits a zero-filled snapshot when its provider reported no usage.
      if (input === 0 && output === 0) {
        input = null;
        output = null;
      }
      const total = input === null || output === null ? null : tokenCount(input + output);
      return { input, output, total, complete: exitOk && finished && !error && total !== null, error };
    },
  };
}
