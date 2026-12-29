# Qwen4 35B-A3B · xhigh

| Run | Result |
|---|---|
| Benchmark version | {{benchmarkVersion}} |
| Status | Successful run |
| When | {{when}} |
| Duration | **{{duration}}** |
| Tokens | At least **{{tokens}}** ({{inputTokens}} input, {{outputTokens}} output) |
| Generation speed | About 103 tokens/s |
| Peak model memory | 41.269 GiB · Metal |
| Agent | OpenCode 2.4.4 · Splash-M1 + DFlash2 |
| Hardware | Apple M2 Max · 12 CPU cores · 38 GPU cores · 96 GiB |
| Weights and context | {{quantization}} · {{weightsGB}} GB · 131,072 tokens |
| Reasoning | xhigh · requested budget of 8,192 tokens |

Qwen4 built *Towers Above the Argun*. In Chrome, we placed a tower on the first map and started the first wave. Infantry appeared on the road.

OpenCode marked the session as `succeeded`. After the final response, the CLI exited with code 1 because a Web Search request had been cancelled early in the run. The token count may be incomplete.

[Play](https://vitarg.github.io/test-llms/qwen4-v2/) · [Source](game/) · [Prompt in Russian](prompt.md) · [Token usage](usage-source.json)

<details>
<summary>Reproduction settings</summary>

The main [Qwen4 model](https://huggingface.co/Qwen/Qwen4-35B-A3B) has about 35 billion parameters, with {{activeParametersB}} billion active per token. For the same two GGUF files, llama.cpp counted {{parametersB}} billion including the n-gram embedding tables and the multi-token prediction module. The separate DFlash2 draft model weighs 0.79 GB.

macOS 26.7.1 (25G241), Splash-M1 1.9.2-m1.1, one request at a time, int8 KV cache. Temperature 0.6, `top_p` 0.95, `top_k` 20. Generation speed is based on the time spent generating 121 responses, excluding prompt processing and tool calls. The system recorded no new swap writes during the run.

</details>
