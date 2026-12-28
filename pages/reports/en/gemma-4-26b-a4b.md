# Gemma 4 26B-A4B IT

| Run | Result |
|---|---|
| Benchmark version | {{benchmarkVersion}} |
| Status | Partial result. The project builds, but opens to a black screen with counters and buttons. |
| When | {{when}} |
| Duration | **{{duration}}** |
| Tokens | **{{tokens}}** total ({{inputTokens}} input, {{outputTokens}} output) |
| Agent | OpenCode 2.4.4 |
| Hardware | Apple M2 Max · 12 CPU cores · 38 GPU cores · 96 GiB |
| Parameters | {{parametersB}} billion total, {{activeParametersB}} billion active per token. [Google model card](https://huggingface.co/google/gemma-4-26B-A4B-it) |
| Weights and context | {{quantization}} · {{weightsGB}} GB · 131,072 tokens |
| Reasoning | Enabled (`enable_thinking: true`) |

In Chrome, the first screen showed counters and buttons on a black background. Clicking **Start Wave** changed the wave counter from 0 to 1. After 12 seconds, no enemies had appeared, gold was still at 200, and health was still at 100%. Tower selection was unavailable. Reloading the page reset the wave counter to 0.

At startup, JavaScript threw `this.game.isCampaignComplete is not a function`. A boolean property on the game object shadows the method of the same name that the interface calls. This prevented testing later levels and saved progress.

[Open build](https://vitarg.github.io/test-llms/gemma-4-26b-a4b/) · [First screen](../../../pages/media/gemma-4.webp) · [Source and setup instructions](game/) · [Prompt in Russian](prompt.md) · [Token usage](usage-source.json) · [Session timing](session-time.json)

<details>
<summary>Reproduction settings</summary>

macOS 26.7.1 (25G241), llama.cpp `b12977-1579b0254`, one slot, `-ngl 99 -fa on`. Sampling settings were temperature 1, `top_p` 0.95, `top_k` 64, `min_p` 0, and `repeat_penalty` 1. [Unsloth weights on Hugging Face](https://huggingface.co/unsloth/gemma-4-26B-A4B-it-GGUF/blob/c099eb48e663fd284577b04978a94ffccb261841/gemma-4-26B-A4B-it-UD-Q6_K.gguf)

The published build came from a clean copy of the model's source, using `npm ci` followed by `npm run build -- --base ./`. Both the local version, started using Gemma's instructions, and the static build opened in Chrome at 1440 × 810. All assets loaded with external network access disabled.

</details>
