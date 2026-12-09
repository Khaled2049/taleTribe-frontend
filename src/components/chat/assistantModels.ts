import type {
  AiModelCatalogItem,
  AiModelPricing,
  AiProviderCatalog,
  AiSettingsSummary,
} from "@/cloudFunctions/aiSettings";

/** One choice in the assistant's model picker. `id` is "provider/model". */
export type PickableModel = {
  id: string;
  label: string;
  providerLabel: string;
  tier: string;
  description?: string;
  /** Price relative to the platform default; null when the writer's own key pays. */
  relativeCost: number | null;
  /** Input tokens the model accepts; null when the catalog doesn't say. */
  contextWindow: number | null;
};

export type ModelChoices = {
  models: PickableModel[];
  /** What runs when the writer has chosen nothing. */
  defaultId: string | null;
  /** True when the writer's own key pays, so no credits are spent. */
  byok: boolean;
};

const TIER_ORDER = ["economy", "fast", "balanced", "quality", "reasoning"];

// Assistant runs read far more than they write; weight the blend to match.
function blendedPrice(pricing: AiModelPricing): number {
  return (
    (3 * pricing.input_pico_usd_per_token + pricing.output_pico_usd_per_token) /
    4
  );
}

function sortByTier(models: PickableModel[]): PickableModel[] {
  const rank = (tier: string) => {
    const index = TIER_ORDER.indexOf(tier);
    return index === -1 ? TIER_ORDER.length : index;
  };
  return [...models].sort(
    (a, b) =>
      rank(a.tier) - rank(b.tier) ||
      (a.relativeCost ?? 0) - (b.relativeCost ?? 0) ||
      a.label.localeCompare(b.label),
  );
}

function findModel(
  catalog: AiProviderCatalog,
  id: string,
): AiModelCatalogItem | undefined {
  const [providerId, modelId] = id.split("/", 2);
  return catalog.providers
    .find((provider) => provider.id === providerId)
    ?.models.find((model) => model.id === modelId);
}

/**
 * The models this writer may pick. A writer with their own key sees that
 * provider's models; everyone else sees the platform's available models,
 * priced against the platform default. creditProxy enforces the same rules.
 */
export function modelChoices(
  catalog: AiProviderCatalog | undefined,
  settings: AiSettingsSummary | undefined,
): ModelChoices {
  if (!catalog) return { models: [], defaultId: null, byok: false };

  if (settings?.active && settings.provider) {
    const provider = catalog.providers.find(
      (item) => item.id === settings.provider,
    );
    if (!provider) return { models: [], defaultId: null, byok: true };
    const models = provider.models.map((model) => ({
      id: `${provider.id}/${model.id}`,
      label: model.label,
      providerLabel: provider.label,
      tier: model.tier,
      description: model.description,
      relativeCost: null,
      contextWindow: model.context_window ?? null,
    }));
    return {
      models: sortByTier(models),
      defaultId: `${provider.id}/${settings.model ?? provider.default_model}`,
      byok: true,
    };
  }

  const defaultId = catalog.platform?.default ?? null;
  const defaultPricing = defaultId
    ? findModel(catalog, defaultId)?.pricing
    : null;
  const reference = defaultPricing ? blendedPrice(defaultPricing) : null;
  const models: PickableModel[] = [];
  for (const provider of catalog.providers) {
    for (const model of provider.models) {
      if (!model.platform || !model.available || !model.pricing) continue;
      models.push({
        id: `${provider.id}/${model.id}`,
        label: model.label,
        providerLabel: provider.label,
        tier: model.tier,
        description: model.description,
        relativeCost: reference
          ? blendedPrice(model.pricing) / reference
          : null,
        contextWindow: model.context_window ?? null,
      });
    }
  }
  return { models: sortByTier(models), defaultId, byok: false };
}

/** "3×", "1.5×", "0.4×"; null when the writer's own key pays. */
export function formatRelativeCost(cost: number | null): string | null {
  if (cost === null || !Number.isFinite(cost)) return null;
  if (cost >= 10) return `${Math.round(cost)}×`;
  const rounded = Math.round(cost * 10) / 10;
  return `${rounded === Math.trunc(rounded) ? rounded.toFixed(0) : rounded}×`;
}

/**
 * The model a run should use: the stored choice if it is still pickable,
 * otherwise none (the platform default). `stale` says a stored choice was dropped.
 */
export function effectiveModel(
  stored: string | null | undefined,
  choices: ModelChoices,
): { id: string | null; stale: boolean } {
  if (!stored) return { id: null, stale: false };
  if (choices.models.some((model) => model.id === stored))
    return { id: stored, stale: false };
  return { id: null, stale: choices.models.length > 0 };
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Resolve `/model <name>`: an exact id, else a model whose label or id
 * contains every word typed. Returns null when nothing or several match.
 */
export function matchModel(
  query: string,
  models: readonly PickableModel[],
): PickableModel | null {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return null;
  const exact = models.find(
    (model) =>
      model.id.toLowerCase() === wanted ||
      model.id.split("/")[1]?.toLowerCase() === wanted ||
      model.label.toLowerCase() === wanted,
  );
  if (exact) return exact;
  const words = normalize(wanted).split(" ").filter(Boolean);
  const hits = models.filter((model) => {
    const haystack = normalize(`${model.label} ${model.id}`);
    return words.every((word) => haystack.includes(word));
  });
  return hits.length === 1 ? hits[0] : null;
}

export const LAST_MODEL_KEY = "tt:assistant:last-model";

export function readLastModel(storage: Pick<Storage, "getItem"> | undefined) {
  try {
    return storage?.getItem(LAST_MODEL_KEY) || null;
  } catch {
    return null;
  }
}

export function writeLastModel(
  storage: Pick<Storage, "setItem" | "removeItem"> | undefined,
  id: string | null,
) {
  try {
    if (id) storage?.setItem(LAST_MODEL_KEY, id);
    else storage?.removeItem(LAST_MODEL_KEY);
  } catch {
    return;
  }
}

/** A readable name for the model a reply reports (bare id or "provider/model"). */
export function modelLabel(
  reported: string | null | undefined,
  models: readonly PickableModel[],
): string | null {
  if (!reported || reported === "unknown") return null;
  const match = models.find(
    (model) => model.id === reported || model.id.endsWith(`/${reported}`),
  );
  return match?.label ?? reported;
}
