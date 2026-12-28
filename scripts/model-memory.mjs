import { execFile } from "node:child_process";
import { basename } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);

async function read(program, args) {
  const { stdout } = await exec(program, args, { timeout: 2000 });
  return stdout.trim();
}

export async function modelMemoryGiB(port, weights, modelID) {
  try {
    const explicit = process.env.TD_MODEL_PID;
    if (!explicit && !/^\d+$/.test(port)) return;
    const listener = explicit || await read("lsof", ["-nP", "-t", `-iTCP:${port}`, "-sTCP:LISTEN"]);
    if (!/^[1-9]\d*$/.test(listener)) return;

    // A sleeping gguf_guard.py also has "llama-server" in its arguments.
    // Match the executable of the listener or its single inference child.
    const table = await read("ps", ["-ax", "-o", "pid=,ppid=,rss=,comm="]);
    const servers = [...table.matchAll(/^ *(\d+) +(\d+) +(\d+) +(.+)$/gm)]
      .filter(([, pid, parent, , command]) => explicit ? pid === explicit
        : (pid === listener || parent === listener) && basename(command) === "llama-server");
    if (servers.length !== 1) return;
    const [, pid, , rss] = servers[0];
    if (weights || pid !== listener) {
      const args = await read("ps", ["-ww", "-p", pid, "-o", "command="]);
      if (weights) {
        const path = args.match(/\s(?:-m|--model)(?:=|\s+)(.+?)(?=\s+-|$)/)?.[1];
        if (!path || basename(path) !== weights) return;
      } else if (!modelID || args.match(/\s--alias(?:=|\s+)(\S+)/)?.[1] !== modelID) return;
    }
    if (Number(rss) > 0) return Number(rss) / 2 ** 20;
  } catch { /* Missing tools, permissions and processes leave the sample unknown. */ }
}
