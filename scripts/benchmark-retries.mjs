// Only inspect structured agent events. Tool output and model text can contain
// arbitrary log fragments, including the word "retry".
export function agentRetries(cli) {
  let last;
  return line => {
    let event;
    try { event = JSON.parse(line); } catch { return false; }
    if (!event?.type) return false;
    let call;
    let attempt;
    if (cli === "opencode" && event.type === "retry") {
      // OpenCode can assign a new messageID on each attempt of the same step.
      call = event.requestID ?? event.sessionID ?? event.messageID;
      attempt = event.attempt;
    } else if (cli === "claude" && event.type === "system" && event.subtype === "api_retry") {
      call = event.request_id ?? event.parent_tool_use_id ?? "root";
      attempt = event.attempt;
    } else if (cli === "codex" && event.type === "error") {
      const reconnect = /^Reconnecting\.{3}\s+(\d+)\//.exec(event.message);
      if (!reconnect) return false;
      call = "turn";
      attempt = Number(reconnect[1]);
    } else if (cli === "vibe" && event.type === "session_retry_updated" && event.retrying) {
      call = event.retrying.call_id ?? event.retrying.callId;
      attempt = event.retrying.retry_attempt ?? event.retrying.retryAttempt;
    } else {
      if (["step_finish", "tool_use", "turn.started", "turn.completed", "item.completed",
        "assistant", "result", "model_attempt_finished"].includes(event.type)) last = undefined;
      return false;
    }
    if (event.error?.status === 429 || event.error_status === 429 || event.retrying?.category === "rate_limit") {
      last = undefined;
      return false;
    }
    if (!call || !Number.isSafeInteger(attempt) || attempt < 1) return false;
    const repeated = last?.call === call && attempt === last.attempt + 1;
    last = { call, attempt };
    return repeated;
  };
}

// Nano's controller reports several safety warnings for a single crash.
// During compaction the CLI may emit no retry event at all. The dedicated
// single-request server logs prefill size, but no stable ID across restarts.
export function nanoRetries() {
  let previous;
  let current;
  let crashed = false;
  return line => {
    const start = /Reserved prefill capacity for (\d+) tokens\b/.exec(line);
    if (start) {
      if (current || previous !== start[1]) previous = undefined;
      current = start[1];
      crashed = false;
    } else if (line.includes("Chat completion:")) {
      previous = current = undefined;
      crashed = false;
    } else if (line.startsWith("Safety stop:")) {
      crashed = true;
    } else if (line.startsWith("Nano unloaded") && current) {
      const repeated = crashed && previous === current;
      previous = crashed ? current : undefined;
      current = undefined;
      crashed = false;
      return repeated;
    }
    return false;
  };
}
