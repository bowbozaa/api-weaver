// Shared request/response handling for the Anthropic Messages API, used by both
// aiService modules so the model and its quirks live in one place.

export const DEFAULT_CLAUDE_MODEL = "claude-sonnet-5-6";

// The default model always thinks, and thinking counts toward max_tokens.
// Callers size maxTokens for the visible answer, so reserve room on top of it.
const THINKING_HEADROOM_TOKENS = 4000;
const MAX_OUTPUT_TOKENS = 128000;

export function buildClaudeRequest(prompt: {
  prompt: string;
  model?: string;
  maxTokens?: number;
}): Record<string, unknown> {
  const model = prompt.model || DEFAULT_CLAUDE_MODEL;
  const maxTokens = prompt.maxTokens || 1000;
  const messages = [{ role: "user", content: prompt.prompt }];

  // Other models may reject `effort`, so a caller-chosen model gets a plain request.
  if (model !== DEFAULT_CLAUDE_MODEL) {
    return { model, max_tokens: maxTokens, messages };
  }

  return {
    model,
    max_tokens: Math.min(maxTokens + THINKING_HEADROOM_TOKENS, MAX_OUTPUT_TOKENS),
    output_config: { effort: "low" },
    messages,
  };
}

export function parseClaudeResponse(data: any): {
  response: string;
  tokensUsed?: number;
  model?: string;
} {
  if (data.stop_reason === "refusal") {
    const category = data.stop_details?.category;
    throw new Error(`Claude declined this request${category ? ` (${category})` : ""}`);
  }

  // Thinking blocks can come before the answer, so select by type, not position.
  const text = (data.content ?? [])
    .filter((block: any) => block.type === "text")
    .map((block: any) => block.text)
    .join("");

  if (!text && data.stop_reason === "max_tokens") {
    throw new Error("Claude ran out of tokens before answering. Increase maxTokens.");
  }

  return {
    response: text,
    tokensUsed: data.usage?.output_tokens,
    model: data.model,
  };
}
