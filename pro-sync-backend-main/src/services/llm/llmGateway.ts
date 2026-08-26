import logger from "../../utils/logger";
import AIBotSettings, {
  IAIBotSettings,
  IAILimitSettings,
  IAIModelSettings,
} from "../../models/aiBotSettingsModel/aiBotSettings.model";
import * as openRouter from "./providers/openRouterProvider";
import { LlmError, isRetryable, ChatMessage, CompletionResult } from "./providers/openRouterProvider";
import * as usageTracker from "./usageTracker";
import { UsageKind } from "./usageTracker";
import { getToolSchemas, executeTool, ToolContext } from "./toolRegistry";

/**
 * Single entry point for every model call in the app.
 *
 * Responsibilities, in order:
 *   1. Load admin-configured models and limits (never hardcoded slugs).
 *   2. Enforce quotas/cooldowns via usageTracker BEFORE spending a request.
 *   3. Try the model chain, falling through on retryable failures only.
 *   4. Record usage and report which model actually answered.
 *
 * Callers (aiService, digests, insight cards) must not talk to a provider SDK
 * directly — that is how the old hardcoded `gemini-1.5-flash` ended up
 * unreachable from configuration.
 */

let settingsCache: { at: number; settings: IAIBotSettings } | null = null;
const SETTINGS_TTL_MS = 60 * 1000;

export const getSettings = async (force = false): Promise<IAIBotSettings> => {
  if (!force && settingsCache && Date.now() - settingsCache.at < SETTINGS_TTL_MS) {
    return settingsCache.settings;
  }
  const settings = await (AIBotSettings as any).getSettings();
  settingsCache = { at: Date.now(), settings };
  return settings;
};

export const invalidateSettingsCache = () => {
  settingsCache = null;
};

export interface GatewayRequest {
  messages: ChatMessage[];
  /** Which capability tier is needed. `narrative` may use a weaker model. */
  purpose?: "assistant" | "narrative";
  responseSchema?: Record<string, any>;
  tools?: any[];
  maxTokens?: number;
  temperature?: number;
  /** Caller identity — required for quota accounting. */
  userId: string;
  isSuper?: boolean;
  /** Explicit Super override of quotas. Never default this to true. */
  override?: boolean;
  kind?: UsageKind;
  /** Raw user text, used for duplicate suppression. */
  queryText?: string;
}

export interface GatewayResult extends CompletionResult {
  /** True when the primary was unavailable and a fallback answered. */
  usedFallback: boolean;
  /** Safe to surface, e.g. "Primary model unavailable — answered by gpt-oss-20b." */
  fallbackNotice?: string;
  usage_budget: {
    orgUsed: number;
    orgLimit: number;
    percentUsed: number;
    warn: boolean;
  };
}

export class QuotaError extends Error {
  constructor(
    message: string,
    public overridable: boolean,
    public retryAfterSeconds?: number,
    public cachedResponse?: any
  ) {
    super(message);
    this.name = "QuotaError";
  }
}

/** Ordered model chain for a purpose. Paid entry only when explicitly enabled. */
const buildChain = (models: IAIModelSettings, purpose: "assistant" | "narrative"): string[] => {
  if (purpose === "narrative") {
    // Prose has no capability requirements, so the cheap narrative model leads
    // and the capable ones back it up.
    return [models.narrativeModel, models.primaryModel, models.fallbackModel].filter(Boolean);
  }
  const chain = [models.primaryModel, models.fallbackModel];
  if (models.enablePaidFallback && models.paidFallbackModel) {
    chain.push(models.paidFallbackModel);
  }
  return chain.filter(Boolean);
};

export const complete = async (req: GatewayRequest): Promise<GatewayResult> => {
  const settings = await getSettings();
  const models: IAIModelSettings = settings.models;
  const limits: IAILimitSettings = settings.limits;
  const kind: UsageKind = req.kind ?? "chat";

  // ── 1. Quota gate ───────────────────────────────────────────────────────
  const verdict = await usageTracker.checkQuota({
    userId: req.userId,
    query: req.queryText,
    kind,
    limits,
    isSuper: Boolean(req.isSuper),
    override: req.override,
  });

  if (!verdict.allowed) {
    throw new QuotaError(
      verdict.reason || "AI request blocked by usage limits.",
      Boolean(verdict.overridable),
      verdict.retryAfterSeconds,
      verdict.cachedResponse
    );
  }

  // ── 2. Model chain ──────────────────────────────────────────────────────
  const chain = buildChain(models, req.purpose ?? "assistant");
  if (chain.length === 0) {
    throw new LlmError("No AI models are configured.", "bad_request");
  }

  const failures: string[] = [];

  for (let i = 0; i < chain.length; i++) {
    const model = chain[i];
    try {
      const result = await openRouter.complete({
        model,
        messages: req.messages,
        maxTokens: req.maxTokens ?? models.maxOutputTokens,
        temperature: req.temperature ?? models.temperature,
        responseSchema: req.responseSchema,
        tools: req.tools,
        timeoutMs: limits.requestTimeoutMs,
      });

      await usageTracker.recordUsage({
        userId: req.userId,
        kind,
        wasOverride: Boolean(req.override),
        query: req.queryText,
        response: result,
      });

      const usedFallback = i > 0;
      if (usedFallback) {
        logger.warn(
          `[llmGateway] Primary chain position(s) failed (${failures.join("; ")}) — answered by ${model}`
        );
      }

      return {
        ...result,
        usedFallback,
        fallbackNotice: usedFallback
          ? `Primary model unavailable — answered by ${model}.`
          : undefined,
        usage_budget: verdict.usage,
      };
    } catch (error: any) {
      failures.push(`${model}: ${error?.message || error}`);

      // Only fall through on transient/availability problems. A malformed
      // request or a bad API key will fail identically on every model, and
      // retrying just burns the budget.
      if (!isRetryable(error) || i === chain.length - 1) {
        logger.error(`[llmGateway] All models failed: ${failures.join(" | ")}`);
        throw error;
      }
      logger.warn(`[llmGateway] ${model} failed (${error?.kind}) — trying next in chain`);
    }
  }

  // Unreachable: the loop either returns or throws.
  throw new LlmError("Model chain exhausted.", "server");
};

/**
 * Structured output helper.
 *
 * Returns parsed, schema-shaped JSON. Used for chart specs and filter sets,
 * where free-text parsing would fail unpredictably.
 */
export const completeStructured = async <T = any>(
  req: GatewayRequest & { responseSchema: Record<string, any> }
): Promise<{ data: T; meta: GatewayResult }> => {
  const result = await complete(req);

  try {
    return { data: JSON.parse(result.content) as T, meta: result };
  } catch {
    // Some models wrap JSON in prose or a fenced block despite the schema.
    // Recover once rather than failing the whole request.
    const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(result.content)?.[1];
    const bare = /\{[\s\S]*\}/.exec(result.content)?.[0];
    const candidate = fenced || bare;

    if (candidate) {
      try {
        return { data: JSON.parse(candidate) as T, meta: result };
      } catch {
        /* fall through to the error below */
      }
    }

    logger.error(
      `[llmGateway] ${result.model} returned unparseable structured output: ${result.content.slice(0, 300)}`
    );
    throw new LlmError(
      "The model returned malformed data. Try rephrasing, or switch to a model that supports structured output.",
      "server"
    );
  }
};

/**
 * Multi-hop tool-calling loop: the assistant's data path.
 *
 * The model is given the tool registry and may chain calls — "which coordinator
 * has the most overdue tasks" needs a lookup then an aggregation. Bounded at
 * `maxHops` so a confused model cannot loop and drain the daily budget.
 *
 * Quota is checked once for the whole conversation turn rather than per hop:
 * one user question is one request from the user's point of view, and charging
 * them five times for the model's own strategy would be arbitrary.
 */
export interface ToolResultRecord {
  name: string;
  source: string;
  /** The rows exactly as the database returned them. */
  data: any;
}

export const completeWithTools = async (
  req: GatewayRequest & { toolContext: ToolContext; maxHops?: number }
): Promise<
  GatewayResult & { toolsUsed: string[]; sources: string[]; toolResults: ToolResultRecord[] }
> => {
  const maxHops = req.maxHops ?? 8;
  const messages: ChatMessage[] = [...req.messages];
  const toolsUsed: string[] = [];
  const sources: string[] = [];
  // Raw rows kept so callers can build charts from real data rather than from
  // anything the model wrote.
  const toolResults: ToolResultRecord[] = [];

  // Memo of calls already made this turn, keyed by tool + arguments. Serves two
  // purposes: it answers a repeated call instantly, and it lets us tell the
  // model it is repeating itself so it moves on instead of looping.
  const seen = new Map<string, { data: any; source: string }>();

  let last: GatewayResult | null = null;

  for (let hop = 0; hop < maxHops; hop++) {
    last = await complete({
      ...req,
      messages,
      tools: getToolSchemas(),
      // Only the first hop counts against quota; later hops are the model
      // continuing the same answer.
      ...(hop > 0 ? { override: true, queryText: undefined } : {}),
    });

    if (!last.toolCalls?.length) {
      // No more tools requested — this is the final answer.
      return { ...last, toolsUsed, sources, toolResults };
    }

    // The assistant turn MUST carry its tool_calls, or the results appended
    // below have nothing to attach to and the model cannot tell it has already
    // asked. Without this the loop degenerates into the same call repeated
    // until the hop ceiling.
    messages.push({
      role: "assistant",
      content: last.content || "",
      tool_calls: last.toolCalls.map((call) => ({
        id: call.id,
        type: "function" as const,
        function: { name: call.name, arguments: JSON.stringify(call.arguments ?? {}) },
      })),
    });

    for (const call of last.toolCalls) {
      const key = `${call.name}:${JSON.stringify(call.arguments ?? {})}`;
      const cached = seen.get(key);

      let payload: any;
      if (cached) {
        logger.warn(`[llmGateway] Model repeated ${call.name} with identical arguments`);
        payload = {
          ...cached.data,
          _note:
            "You already called this tool with these exact arguments and received this result. " +
            "Do not call it again — either use a different tool or different arguments, or answer now.",
        };
      } else {
        const result = await executeTool(call.name, call.arguments, req.toolContext);
        seen.set(key, { data: result.data, source: result.source });
        sources.push(result.source);
        toolsUsed.push(call.name);
        toolResults.push({ name: call.name, source: result.source, data: result.data });
        payload = result.data;
      }

      messages.push({
        role: "tool",
        tool_call_id: call.id,
        name: call.name,
        content: JSON.stringify(payload),
      });
    }
  }

  logger.warn(
    `[llmGateway] Tool loop hit the ${maxHops}-hop ceiling. Tools used: ${toolsUsed.join(", ") || "none"}`
  );

  // Ask for an answer from what was already gathered rather than returning an
  // apology. The data is in `messages`; failing to summarise it wastes every
  // request spent getting there.
  try {
    const salvage = await complete({
      ...req,
      messages: [
        ...messages,
        {
          role: "user",
          content:
            "Stop calling tools. Answer now using only the data already gathered above. " +
            "State plainly what you could not determine rather than guessing.",
        },
      ],
      tools: undefined,
      override: true,
      queryText: undefined,
    });
    return { ...salvage, toolsUsed, sources, toolResults };
  } catch {
    return {
      ...(last as GatewayResult),
      content:
        (last?.content || "") +
        "\n\n_I gathered data but couldn't complete the analysis within the step limit. Try a narrower question._",
      toolsUsed,
      sources,
      toolResults,
    };
  }
};

export { LlmError };
export default { complete, completeStructured, completeWithTools, getSettings, invalidateSettingsCache };
