import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import * as mainService from "../services/aiService";
import * as contentService from "../content-mcp/services/aiService";

const realFetch = globalThis.fetch;
const realKey = process.env.ANTHROPIC_API_KEY;
let sent: any;

function mockClaude(body: unknown, status = 200) {
  globalThis.fetch = (async (_url: any, init: any) => {
    sent = JSON.parse(init.body);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
}

beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = "test-key";
});

afterEach(() => {
  globalThis.fetch = realFetch;
  if (realKey === undefined) delete process.env.ANTHROPIC_API_KEY;
  else process.env.ANTHROPIC_API_KEY = realKey;
});

for (const [name, { callClaude }] of [
  ["services", mainService],
  ["content-mcp", contentService],
] as const) {
  test(`${name}: default request and answer after a thinking block`, async () => {
    mockClaude({
      model: "claude-sonnet-5-6",
      stop_reason: "end_turn",
      content: [
        { type: "thinking", thinking: "", signature: "x" },
        { type: "text", text: "Hello " },
        { type: "text", text: "world" },
      ],
      usage: { output_tokens: 42 },
    });
    const result = await callClaude({ prompt: "hi", maxTokens: 500 });
    assert.deepEqual(result, { response: "Hello world", tokensUsed: 42, model: "claude-sonnet-5-6" });
    assert.deepEqual(sent, {
      model: "claude-sonnet-5-6",
      max_tokens: 4500,
      output_config: { effort: "low" },
      messages: [{ role: "user", content: "hi" }],
    });
  });

  test(`${name}: caller-chosen model gets a plain request`, async () => {
    mockClaude({ content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" });
    await callClaude({ prompt: "hi", model: "claude-haiku-4-5", maxTokens: 500 });
    assert.deepEqual(sent, {
      model: "claude-haiku-4-5",
      max_tokens: 500,
      messages: [{ role: "user", content: "hi" }],
    });
  });

  test(`${name}: refusal, exhausted tokens and API errors are not empty successes`, async () => {
    mockClaude({ stop_reason: "refusal", stop_details: { category: "cyber" }, content: [] });
    await assert.rejects(callClaude({ prompt: "hi" }), /declined this request \(cyber\)/);
    mockClaude({ stop_reason: "max_tokens", content: [{ type: "thinking", thinking: "" }] });
    await assert.rejects(callClaude({ prompt: "hi" }), /ran out of tokens/);
    mockClaude({ error: { type: "not_found_error" } }, 404);
    await assert.rejects(callClaude({ prompt: "hi" }), /Claude API error: 404/);
  });
}
