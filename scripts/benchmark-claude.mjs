export function args(model, prompt) {
  return [
    '--print', '--verbose', '--output-format', 'stream-json',
    '--permission-mode', 'acceptEdits', '--safe-mode',
    '--model', model, '--', prompt,
  ];
}

function sum(counts) {
  if (!counts.length || !counts.every(value => Number.isSafeInteger(value) && value >= 0)) {
    return null;
  }
  return counts.reduce((total, count) => total + count, 0);
}

function rawInput(usage) {
  return sum([usage.input_tokens, usage.cache_creation_input_tokens ?? 0, usage.cache_read_input_tokens ?? 0]);
}

export function createMeter() {
  let final;
  const observedInputs = new Map();
  return {
    event(record) {
      if (record.type === 'result') {
        final = record;
      } else if (record.type === 'assistant' && !record.parent_tool_use_id) {
        // A single response can produce several blocks with the same message ID.
        const message = record.message;
        if (message?.id && message.usage) observedInputs.set(message.id, rawInput(message.usage));
      }
    },
    result() {
      // modelUsage is cumulative for this fresh session and includes nested calls.
      // https://code.claude.com/docs/en/agent-sdk/cost-tracking
      const models = Object.values(final?.modelUsage ?? {});
      let input = sum(models.map(model =>
        sum([model?.inputTokens, model?.cacheCreationInputTokens, model?.cacheReadInputTokens])));
      let output = sum(models.map(model => model?.outputTokens));
      let complete = input !== null && output !== null;
      const crashed = final?.subtype === 'error_during_execution';

      if (!models.length || (crashed && input === 0 && output === 0)) {
        // A crash can emit zeroed totals. Earlier assistant events only expose
        // observed input; their output counts are message-start placeholders.
        const usage = !crashed && final?.usage;
        input = usage ? rawInput(usage) : sum([...observedInputs.values()]);
        output = usage ? sum([usage.output_tokens]) : null;
        complete = false;
      }

      let error;
      if (final?.is_error || (final && final.subtype !== 'success')) {
        error = final.terminal_reason || (final.subtype === 'success' ? 'Claude Code API error' : final.subtype);
      }
      return { input, output, total: sum([input, output]), complete, error };
    },
  };
}
