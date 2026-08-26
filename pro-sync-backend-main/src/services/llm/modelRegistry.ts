import logger from "../../utils/logger";

/**
 * Live view of the OpenRouter model catalogue.
 *
 * Exists because free model slugs churn: providers pull, rename or reprice
 * `:free` variants with no notice. A hardcoded slug is a future outage, and the
 * failure mode is nasty — the request either errors or silently starts billing
 * against the paid variant.
 *
 * Two jobs:
 *   1. Validate configured slugs AT SAVE TIME, including capability flags, so a
 *      model that cannot do tool calling is rejected in the settings UI rather
 *      than discovered when a chart request mangles itself at runtime.
 *   2. Tell the gateway which capabilities a model actually has, so it can route
 *      (or refuse) rather than assume.
 */

const OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models";

/** Catalogue changes slowly; an hour avoids hammering it on every settings read. */
const CACHE_TTL_MS = 60 * 60 * 1000;

/** Never let a catalogue fetch hold up a user-facing request. */
const FETCH_TIMEOUT_MS = 10000;

export interface ModelCapabilities {
  id: string;
  contextLength: number;
  supportsTools: boolean;
  supportsStructuredOutput: boolean;
  supportsImageOutput: boolean;
  supportsImageInput: boolean;
  isFree: boolean;
  promptPricePerMillion: number;
  completionPricePerMillion: number;
}

let cache: { at: number; models: Map<string, ModelCapabilities> } | null = null;
let inFlight: Promise<Map<string, ModelCapabilities>> | null = null;

const parseModel = (m: any): ModelCapabilities => {
  const params: string[] = m.supported_parameters || [];
  const outMods: string[] = m.architecture?.output_modalities || [];
  const inMods: string[] = m.architecture?.input_modalities || [];

  return {
    id: m.id,
    contextLength: m.context_length || 0,
    supportsTools: params.includes("tools"),
    // Either flag is enough in practice — some providers advertise one, some both.
    supportsStructuredOutput:
      params.includes("structured_outputs") || params.includes("response_format"),
    supportsImageOutput: outMods.includes("image"),
    supportsImageInput: inMods.includes("image"),
    isFree: String(m.id).endsWith(":free"),
    promptPricePerMillion: parseFloat(m.pricing?.prompt || "0") * 1e6,
    completionPricePerMillion: parseFloat(m.pricing?.completion || "0") * 1e6,
  };
};

/**
 * Fetch (or return cached) capabilities for every OpenRouter model.
 *
 * Concurrent callers share one in-flight request rather than each triggering
 * their own fetch.
 */
export const getCatalogue = async (
  forceRefresh = false
): Promise<Map<string, ModelCapabilities>> => {
  if (!forceRefresh && cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.models;
  }
  if (inFlight) return inFlight;

  inFlight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const res = await fetch(OPENROUTER_MODELS_URL, { signal: controller.signal });
      if (!res.ok) throw new Error(`OpenRouter returned ${res.status}`);

      const body: any = await res.json();
      const models = new Map<string, ModelCapabilities>();
      for (const m of body.data || []) {
        models.set(m.id, parseModel(m));
      }

      cache = { at: Date.now(), models };
      logger.info(`[modelRegistry] Catalogue refreshed — ${models.size} models`);
      return models;
    } catch (error: any) {
      logger.warn(`[modelRegistry] Catalogue fetch failed: ${error?.message}`);
      // Serve stale rather than nothing: an outdated catalogue is far better
      // than blocking the assistant because OpenRouter is briefly unreachable.
      if (cache) return cache.models;
      return new Map<string, ModelCapabilities>();
    } finally {
      clearTimeout(timer);
      inFlight = null;
    }
  })();

  return inFlight;
};

export const getCapabilities = async (
  modelId: string
): Promise<ModelCapabilities | null> => {
  const catalogue = await getCatalogue();
  return catalogue.get(modelId) || null;
};

export type ModelRole = "primary" | "fallback" | "paidFallback" | "narrative" | "image";

/** What each slot must be able to do. */
const REQUIREMENTS: Record<ModelRole, { tools: boolean; structured: boolean; imageOut: boolean }> = {
  primary: { tools: true, structured: true, imageOut: false },
  fallback: { tools: true, structured: true, imageOut: false },
  paidFallback: { tools: true, structured: true, imageOut: false },
  // Prose only — no capability requirements, which is why glm-5.2 is usable here
  // and nowhere else.
  narrative: { tools: false, structured: false, imageOut: false },
  image: { tools: false, structured: false, imageOut: true },
};

export interface ValidationResult {
  ok: boolean;
  reason?: string;
  capabilities?: ModelCapabilities;
}

/**
 * Validate a slug for a given slot. Call this on settings save.
 *
 * If the catalogue is unreachable we allow the value through with a warning
 * rather than blocking configuration on a third-party outage — the gateway
 * still falls back safely at runtime.
 */
export const validateModelForRole = async (
  modelId: string,
  role: ModelRole
): Promise<ValidationResult> => {
  if (!modelId || !modelId.trim()) {
    return { ok: false, reason: "Model ID is empty." };
  }

  const catalogue = await getCatalogue();
  if (catalogue.size === 0) {
    logger.warn(`[modelRegistry] Catalogue unavailable — accepting "${modelId}" unvalidated`);
    return { ok: true };
  }

  const caps = catalogue.get(modelId);
  if (!caps) {
    return {
      ok: false,
      reason: `"${modelId}" is not available on OpenRouter. It may have been renamed or withdrawn.`,
    };
  }

  const need = REQUIREMENTS[role];
  const missing: string[] = [];
  if (need.tools && !caps.supportsTools) missing.push("tool calling");
  if (need.structured && !caps.supportsStructuredOutput) missing.push("structured output");
  if (need.imageOut && !caps.supportsImageOutput) missing.push("image generation");

  if (missing.length) {
    return {
      ok: false,
      reason: `"${modelId}" does not support ${missing.join(" or ")}, which the ${role} slot requires. Charts and data queries would fail with this model.`,
      capabilities: caps,
    };
  }

  return { ok: true, capabilities: caps };
};

/**
 * Models suitable for a slot, for populating a settings dropdown.
 * Free models first, then cheapest — the order someone picking a model wants.
 */
export const listModelsForRole = async (role: ModelRole): Promise<ModelCapabilities[]> => {
  const catalogue = await getCatalogue();
  const need = REQUIREMENTS[role];

  return Array.from(catalogue.values())
    .filter((m) => {
      if (need.tools && !m.supportsTools) return false;
      if (need.structured && !m.supportsStructuredOutput) return false;
      if (need.imageOut && !m.supportsImageOutput) return false;
      if (!need.imageOut && m.supportsImageOutput) return false; // image models aren't chat models
      return true;
    })
    .sort((a, b) => {
      if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
      const aCost = a.promptPricePerMillion + a.completionPricePerMillion;
      const bCost = b.promptPricePerMillion + b.completionPricePerMillion;
      if (aCost !== bCost) return aCost - bCost;
      return b.contextLength - a.contextLength;
    });
};

export default { getCatalogue, getCapabilities, validateModelForRole, listModelsForRole };
