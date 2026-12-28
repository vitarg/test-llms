# Qwen4 35B-A3B · xhigh

| Run | Result |
|---|---|
| Benchmark version | {{benchmarkVersion}} |
| Status | Completed |
| When | {{when}} |
| Duration | **{{duration}}** |
| Tokens | **{{tokens}}** total ({{inputTokens}} input, {{outputTokens}} output) |
| Agent | OpenCode 2.4.4 |
| Hardware | Apple M2 Max · 12 CPU cores · 38 GPU cores · 96 GiB |
| Parameters | llama.cpp reported {{parametersB}} billion in the loaded GGUF files. The main model has about 35 billion parameters, with about {{activeParametersB}} billion active per token. The total also includes the n-gram embedding tables and the multi-token prediction module. [Qwen model card](https://huggingface.co/Qwen/Qwen4-35B-A3B) |
| Weights and context | {{quantization}} · {{weightsGB}} GB · 131,072 tokens |
| Reasoning | The xhigh profile requested 8,192 tokens. The server default was 1,024. The effective limit is unconfirmed. |

The duration comes from the model session. OpenCode kept running after the session ended and had to be stopped manually. When package installation failed during the build, Qwen copied dependencies from Astra's game directory.

[Play](https://vitarg.github.io/test-llms/qwen4/) · [Source](game/) · [Prompt in Russian](prompt.md) · [Token usage](usage-source.json)

<details>
<summary>Reproduction settings</summary>

macOS 26.7.1 (25G241), llama.cpp `b12977-1579b0254`, one slot, `-ngl 99 -fa on`. The weights were split across two GGUF files. The server used temperature 0.6, `top_p` 0.95, `top_k` 20, `min_p` 0, `presence_penalty` 0, and `repeat_penalty` 1.

</details>
