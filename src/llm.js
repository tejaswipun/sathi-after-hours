import { config } from './config.js';

// Direct call to the Messages API (no SDK dependency; supports tool use + prompt caching).
export async function callClaude({ system, messages, tools, maxTokens = 400, toolChoice, model }) {
  const body = { model: model || config.model, max_tokens: maxTokens, system, messages };
  if (tools && tools.length) body.tools = tools;
  if (toolChoice) body.tool_choice = toolChoice;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.anthropicKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

// $/million tokens for the chat model (Haiku 4.5: $1 in / $5 out). Every reply is priced so
// margin shows up in the database instead of being discovered on the invoice.
const IN_PER_MTOK = 1;
const OUT_PER_MTOK = 5;
const CACHE_WRITE_MULT = 1.25;
const CACHE_READ_MULT = 0.1;

export function usageCost(usage = {}) {
  const inTok = usage.input_tokens || 0;
  const outTok = usage.output_tokens || 0;
  const cacheWrite = usage.cache_creation_input_tokens || 0;
  const cacheRead = usage.cache_read_input_tokens || 0;
  return (
    (inTok / 1e6) * IN_PER_MTOK +
    (outTok / 1e6) * OUT_PER_MTOK +
    (cacheWrite / 1e6) * IN_PER_MTOK * CACHE_WRITE_MULT +
    (cacheRead / 1e6) * IN_PER_MTOK * CACHE_READ_MULT
  );
}
