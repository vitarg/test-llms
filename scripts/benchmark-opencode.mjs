import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execute = promisify(execFile);

export function args(model, prompt) {
  return ["run", "--format", "json", "--model", model, prompt];
}

export function sumCounters(rows) {
  let input = 0;
  let output = 0;
  let complete = true;
  for (const tokens of rows) {
    // OpenCode's input excludes both cache buckets; output excludes reasoning.
    const parts = [tokens?.input, tokens?.output, tokens?.reasoning, tokens?.cache?.read, tokens?.cache?.write];
    if (!parts.every(n => Number.isSafeInteger(n) && n >= 0) || parts.every(n => n === 0)) {
      // Providers without usage can produce all-zero placeholders.
      complete = false;
      continue;
    }
    input += tokens.input + tokens.cache.read + tokens.cache.write;
    output += tokens.output + tokens.reasoning;
  }
  if (!input && !output) return { input: null, output: null, total: null, complete: false };
  return { input, output, total: input + output, complete };
}

async function sessionUsage(rootID, cwd) {
  async function get(path) {
    const { stdout } = await execute("opencode", ["api", "get", path], {
      cwd, timeout: 5000, maxBuffer: 8 * 1024 * 1024,
    });
    return JSON.parse(stdout);
  }

  const { data: root } = await get(`/api/session/${encodeURIComponent(rootID)}`);
  if (root?.id !== rootID || root.parentID) throw new Error("Unexpected OpenCode session");
  const sessions = new Map([[rootID, root]]);
  // The run stream only contains root events. The API also records compactions
  // and a separate cumulative counter for every child session.
  for (const parent of sessions.values()) {
    const query = new URLSearchParams({ parentID: parent.id, limit: "100" });
    const cursors = new Set();
    while (true) {
      const page = await get(`/api/session?${query}`);
      for (const child of page.data) {
        if (!child.id || child.parentID !== parent.id) throw new Error("Unexpected OpenCode child session");
        sessions.set(child.id, child);
      }
      const next = page.cursor?.next;
      if (!page.data.length || !next) break;
      if (cursors.has(next)) throw new Error("Repeated OpenCode page");
      cursors.add(next);
      query.set("cursor", next);
    }
  }
  return Array.from(sessions.values(), ({ id, parentID, tokens, outcome }) => ({ id, parentID, tokens, outcome }));
}

export function createMeter() {
  const steps = new Map();
  let sessionID;
  let error;
  return {
    event(record) {
      if (!sessionID && typeof record.sessionID === "string") sessionID = record.sessionID;
      if (record.type === "error") error = record.error?.message || record.error?.data?.message || "Ошибка OpenCode";
      if (record.type === "step_finish" && record.part?.id) steps.set(record.part.id, record.part.tokens);
    },
    async result(exitOk, { cwd } = {}) {
      const observed = sumCounters(steps.values());
      if (sessionID) {
        try {
          const sessions = await sessionUsage(sessionID, cwd);
          const counts = sumCounters(sessions.map(session => session.tokens));
          const root = sumCounters([sessions[0].tokens]);
          const behind = observed.input > (root.input ?? 0) || observed.output > (root.output ?? 0);
          // A stopped process or failed request can leave usage unreported.
          const finished = sessions.every(session => session.outcome === "succeeded");
          const evidence = { source: "opencode api /api/session", sessions };
          if (behind) return { ...observed, complete: false, error, evidence };
          return {
            ...counts, complete: counts.complete && (!steps.size || observed.complete) && finished && exitOk && !error,
            error, evidence,
          };
        } catch {
          // Older/offline CLI versions may only expose per-step JSONL records.
        }
      }
      return { ...observed, complete: false, error };
    },
  };
}
