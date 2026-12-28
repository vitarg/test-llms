# Inkling 2 Mini · xhigh

| Run | Result |
|---|---|
| Benchmark version | {{benchmarkVersion}} |
| Status | Partial result. The game does not start. |
| When | {{when}} |
| Duration | **{{duration}}** |
| Tokens | At least **{{tokens}}** ({{inputTokens}} input, {{outputTokens}} output). Usage for the final request is unknown. |
| Agent | OpenCode 2.4.4 |
| Hardware | Apple M2 Max · 12 CPU cores · 38 GPU cores · 96 GiB |
| Parameters | {{parametersB}} billion total, {{activeParametersB}} billion active per token. With three passes through layers that share weights, the computation is equivalent to 5.4 billion active parameters per token. [Thinking Machines model card](https://huggingface.co/thinkingmachines/Inkling-2-Mini) |
| Weights and context | {{quantization}} · {{weightsGB}} GB · 131,072 tokens |
| Reasoning | xhigh |

For *Mountain Frontier*, the model wrote code for three levels, terrain, towers, enemies, and combat. OpenCode stopped the run after it timed out waiting for a response. The build fails because `src/main.js` is missing. In local development mode, Chrome shows the menu, but choosing **Start Campaign** does not open a map.

[First screen in development mode](../../../pages/media/inkling-2-mini.webp) · [Source](game/) · [Prompt in Russian](prompt.md) · [Token usage](usage-source.json) · [Session timing](session-time.json)

<details>
<summary>Reproduction settings</summary>

macOS 26.7.1 (25G241), llama.cpp `b12977-1579b0254`, one slot, `-ngl 99 -fa on`. The weight file was `Inkling-2-Mini-UD-Q4_K_M.gguf`, revision `8078d149286eec7193795413b9e0643da6d11fa1`. The server used `reasoning_effort` xhigh, temperature 1, `top_p` 1, `top_k` 0, `min_p` 0, and `repeat_penalty` 1.

To reproduce the build, run `npm ci` and then `npm run build` from `game/`. Use `npm run dev` to open the menu. In Chrome at 1440 × 810 with external network access disabled, the request for `/src/main.js` returned HTTP 404.

</details>
