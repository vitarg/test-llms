import { execFileSync } from "node:child_process";
import { cpus, totalmem } from "node:os";
import { basename } from "node:path";

const unknown = "нет данных";

function command(program, args, cwd) {
  try {
    return execFileSync(program, args, {
      cwd, encoding: "utf8", timeout: 3500, maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch { return ""; }
}

function parseJSON(text) {
  try { return JSON.parse(text); } catch { return null; }
}

function contextLimit(value) {
  const size = Number(value);
  if (Number.isSafeInteger(size) && size > 0) return size;
}

function hardware() {
  const cpu = cpus();
  let gpu;
  if (process.platform === "darwin") {
    const info = parseJSON(command("system_profiler", ["SPDisplaysDataType", "-json"]));
    gpu = info?.SPDisplaysDataType?.map(g => [g.sppci_model, g.sppci_cores && `${g.sppci_cores} ядер`].filter(Boolean).join(", ")).join(" / ");
  } else {
    gpu = command("nvidia-smi", ["--query-gpu=name,memory.total", "--format=csv,noheader"]);
  }
  return `${cpu[0]?.model ?? unknown}, CPU × ${cpu.length}, RAM ${(totalmem() / 2 ** 30).toFixed(1)} ГиБ, GPU: ${gpu || unknown}`;
}

async function json(url, options) {
  try {
    const response = await fetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(2000) });
    if (response.ok) return await response.json();
  } catch { /* Metadata is optional, including when a model has not loaded yet. */ }
}

export async function localModelSettings(cli, model, cwd) {
  let endpoint, variant, definition, profile;
  let modelID = model;
  if (cli === "opencode") {
    const slash = model.indexOf("/");
    if (slash < 1) return;
    const providerID = model.slice(0, slash);
    [modelID, variant] = model.slice(slash + 1).split("#");
    const sources = parseJSON(command("opencode", ["debug", "config"], cwd));
    for (const source of Array.isArray(sources) ? sources : []) {
      const provider = source?.info?.providers?.[providerID];
      endpoint = provider?.settings?.baseURL ?? endpoint;
      definition = provider?.models?.[modelID] ?? definition;
    }
    profile = definition?.variants?.find?.(v => v.id === variant)?.body;
    modelID = definition?.modelID ?? modelID;
  } else if (cli === "vibe") {
    endpoint = process.env.VIBE_API_BASE;
  } else {
    endpoint = cli === "codex" ? process.env.OPENAI_BASE_URL : process.env.ANTHROPIC_BASE_URL;
  }
  let url;
  try { url = new URL(endpoint); } catch { return; }
  if (!["http:", "https:"].includes(url.protocol) || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return;

  const [props, models, running] = await Promise.all([
    json(new URL("/props", url)), json(new URL("/v1/models", url)), json(new URL("/api/ps", url)),
  ]);
  const listed = models?.data?.find?.(m => m.id === modelID);
  const singleMatch = models?.data?.length === 1 && listed;
  const llama = props?.model_alias === modelID || (!props?.model_alias && singleMatch) ? props : null;
  const ollama = running?.models?.find?.(m => [m.name, m.model].some(id => id === modelID || id === modelID + ":latest"));
  const weights = llama?.model_path && basename(llama.model_path);
  const quant = weights?.match(/(?:^|[-_.])((?:UD-)?I?Q\d[\w]*|BF16|F16|F32)(?=[-.]|$)/i)?.[1];
  const kind = llama?.model_ftype ?? listed?.meta?.ftype ?? ollama?.details?.quantization_level;
  const reasoning = [];
  if (cli === "vibe" && process.env.VIBE_THINKING) reasoning.push(`thinking ${process.env.VIBE_THINKING}`);
  if (variant) reasoning.push(`профиль ${variant}`);
  if (profile?.reasoning_effort) reasoning.push(`effort ${profile.reasoning_effort}`);
  if (Number.isFinite(profile?.reasoning_budget_tokens)) reasoning.push(`бюджет профиля ${profile.reasoning_budget_tokens} токенов`);
  const params = llama?.default_generation_settings?.params;
  let serverBudget = params?.reasoning_budget_tokens;
  if (serverBudget == null && weights && url.port) {
    const pid = command("lsof", ["-nP", "-t", `-iTCP:${url.port}`, "-sTCP:LISTEN"]);
    if (/^\d+$/.test(pid)) {
      const args = command("ps", ["-p", pid, "-o", "command="]);
      if (args.includes(weights) && /(?:^|\/)llama-server\s/.test(args)) {
        serverBudget = args.match(/\s--reasoning-budget(?:=|\s+)(-?\d+)\b/)?.[1];
      }
    }
  }
  if (serverBudget != null) reasoning.push(`бюджет сервера по умолчанию ${serverBudget}`);
  return {
    port: url.port, weights, modelID,
    hardware: hardware(),
    quantization: [quant, kind && kind !== quant && kind, weights].filter(Boolean).join(" · ") || unknown,
    profileContext: contextLimit(cli === "vibe" ? process.env.VIBE_CONTEXT_LENGTH : definition?.limit?.context),
    context: contextLimit(llama?.default_generation_settings?.n_ctx)
      ?? contextLimit(ollama?.context_length) ?? contextLimit(listed?.meta?.n_ctx),
    reasoning: reasoning.join(", ") || "профиль не указан, эффективные настройки неизвестны",
  };
}
