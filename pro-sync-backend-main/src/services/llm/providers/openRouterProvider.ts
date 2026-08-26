import logger from "../../../utils/logger";

/**
 * Thin OpenRouter client.
 *
 * Deliberately not the OpenAI SDK: OpenRouter's chat-completions endpoint is
 * OpenAI-compatible but adds its own headers and error shapes, and we need
 * precise control over aborts and 429 handling. A hand-rolled fetch is ~100
 * lines and avoids pinning a second SDK.
 */

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | any[];
  tool_call_id?: string;
  name?: string;
  /**
   * Required on an assistant turn that requested tools.
   *
   * The OpenAI protocol correlates each `role: "tool"` result to the call that
   * produced it via `tool_call_id`. Omitting this leaves the tool results
   * orphaned and the assistant with no record of having called anything — so
   * the model re-issues the identical call every hop until the loop gives up.
   */
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
}

export interface CompletionRequest {
  model: string;
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  /** JSON Schema for structured output. */
  responseSchema?: Record<string, any>;
  /** OpenAI-style tool definitions. */
  tools?: any[];
  timeoutMs?: number;
}

export interface CompletionResult {
  content: string;
  toolCalls?: Array<{ id: string; name: string; arguments: any }>;
  model: string;
  usage?: { promptTokens: number; completionTokens: number };
  finishReason?: string;
}

/** Distinguishable so the gateway can decide whether falling back is worthwhile. */
export class LlmError extends Error {
  constructor(
    message: string,
    public kind:
      | "rate_limited"
      | "timeout"
      | "auth"
      | "model_unavailable"
      | "bad_request"
      | "server"
      | "network",
    public status?: number,
    public retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/** Only these are worth retrying on a different model. */
export const isRetryable = (e: unknown): boolean =>
  e instanceof LlmError &&
  ["rate_limited", "model_unavailable", "server", "network", "timeout"].includes(e.kind);

const classify = (status: number, body: any): LlmError => {
  const detail = body?.error?.message || body?.message || `HTTP ${status}`;

  if (status === 401 || status === 403) {
    return new LlmError(
      "OpenRouter rejected the API key. Check OPENROUTER_API_KEY.",
      "auth",
      status
    );
  }
  if (status === 429) {
    const retryAfter = Number(body?.error?.metadata?.retry_after) || undefined;
    return new LlmError(
      "Rate limited by OpenRouter.",
      "rate_limited",
      status,
      retryAfter
    );
  }
  if (status === 404) {
    return new LlmError(
      `Model not found on OpenRouter — it may have been withdrawn or renamed. (${detail})`,
      "model_unavailable",
      status
    );
  }
  if (status >= 500) return new LlmError(detail, "server", status);
  return new LlmError(detail, "bad_request", status);
};

export const complete = async (req: CompletionRequest): Promise<CompletionResult> => {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new LlmError(
      "OPENROUTER_API_KEY is not configured on the server.",
      "auth"
    );
  }

  const controller = new AbortController();
  const timeoutMs = req.timeoutMs ?? 45000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const body: any = {
    model: req.model,
    messages: req.messages,
    max_tokens: req.maxTokens ?? 2048,
    temperature: req.temperature ?? 0.3,
  };

  if (req.responseSchema) {
    body.response_format = {
      type: "json_schema",
      json_schema: { name: "response", strict: true, schema: req.responseSchema },
    };
  }
  if (req.tools?.length) {
    body.tools = req.tools;
    body.tool_choice = "auto";
  }

  try {
    const res = await fetch(OPENROUTER_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        // OpenRouter uses these for its dashboard attribution.
        "HTTP-Referer": process.env.APP_PUBLIC_URL || "https://prosync.local",
        "X-Title": "ProSync",
      },
      body: JSON.stringify(body),
    });

    const payload: any = await res.json().catch(() => ({}));
    if (!res.ok) throw classify(res.status, payload);

    const choice = payload.choices?.[0];
    if (!choice) {
      throw new LlmError("Model returned no choices.", "server", res.status);
    }

    const toolCalls = (choice.message?.tool_calls || []).map((tc: any) => {
      let args: any = {};
      try {
        args = JSON.parse(tc.function?.arguments || "{}");
      } catch {
        // A model can emit malformed JSON arguments. Surface it as empty rather
        // than throwing — the gateway will report the tool call as unusable.
        logger.warn(`[openRouter] Unparseable tool arguments from ${req.model}`);
      }
      return { id: tc.id, name: tc.function?.name, arguments: args };
    });

    return {
      content: choice.message?.content || "",
      toolCalls: toolCalls.length ? toolCalls : undefined,
      model: payload.model || req.model,
      usage: payload.usage
        ? {
            promptTokens: payload.usage.prompt_tokens || 0,
            completionTokens: payload.usage.completion_tokens || 0,
          }
        : undefined,
      finishReason: choice.finish_reason,
    };
  } catch (error: any) {
    if (error instanceof LlmError) throw error;
    if (error?.name === "AbortError") {
      throw new LlmError(
        `The model did not respond within ${Math.round(timeoutMs / 1000)}s.`,
        "timeout"
      );
    }
    throw new LlmError(error?.message || "Network error calling OpenRouter.", "network");
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Generate an image.
 *
 * NOTE: only ever called for illustrative content. Anything containing numbers
 * is rendered deterministically by chartRenderService — a generative model asked
 * for a chart invents the figures.
 */
export const generateImage = async (opts: {
  model: string;
  prompt: string;
  timeoutMs?: number;
}): Promise<{ base64?: string; url?: string; model: string }> => {
  const result = await complete({
    model: opts.model,
    messages: [{ role: "user", content: opts.prompt }],
    timeoutMs: opts.timeoutMs ?? 90000,
  });

  // OpenRouter returns images either inline as a data URL in the content, or as
  // a hosted URL, depending on the upstream provider.
  const dataUrl = /!\[.*?\]\((data:image\/[^)]+)\)/.exec(result.content)?.[1];
  if (dataUrl) {
    return { base64: dataUrl.split(",")[1], model: result.model };
  }
  const httpUrl = /https?:\/\/\S+\.(?:png|jpe?g|webp)/i.exec(result.content)?.[0];
  if (httpUrl) return { url: httpUrl, model: result.model };

  throw new LlmError("The image model returned no image.", "server");
};

export default { complete, generateImage, LlmError, isRetryable };
