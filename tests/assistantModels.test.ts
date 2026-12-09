import { describe, expect, it } from "vitest";
import type {
  AiProviderCatalog,
  AiSettingsSummary,
} from "@/cloudFunctions/aiSettings";
import {
  effectiveModel,
  formatRelativeCost,
  matchModel,
  modelChoices,
  modelLabel,
  readLastModel,
  writeLastModel,
} from "@/components/chat/assistantModels";

const price = (input: number, output: number) => ({
  input_pico_usd_per_token: input,
  output_pico_usd_per_token: output,
});

const catalog: AiProviderCatalog = {
  version: 1,
  providers: [
    {
      id: "gemini",
      label: "Gemini",
      description: "",
      default_model: "gemini-2.5-flash",
      models: [
        {
          id: "lite",
          label: "Gemini Lite",
          tier: "economy",
          capabilities: [],
          platform: true,
          available: true,
          pricing: price(100, 100),
        },
        {
          id: "pro",
          label: "Gemini Pro",
          tier: "quality",
          capabilities: [],
          platform: true,
          available: true,
          pricing: price(300, 300),
        },
        {
          id: "private",
          label: "Not offered",
          tier: "fast",
          capabilities: [],
          platform: false,
          available: false,
          pricing: price(1, 1),
        },
      ],
    },
    {
      id: "anthropic",
      label: "Anthropic",
      description: "",
      default_model: "claude-haiku",
      models: [
        {
          id: "claude-sonnet",
          label: "Claude Sonnet",
          tier: "balanced",
          capabilities: [],
          platform: true,
          available: false,
          pricing: price(500, 500),
        },
        {
          id: "claude-haiku",
          label: "Claude Haiku",
          tier: "fast",
          capabilities: [],
          platform: true,
          available: true,
          pricing: null,
        },
      ],
    },
  ],
  platform: { default: "gemini/lite", routes: {}, mock: false },
};

const platformUser: AiSettingsSummary = {
  active: false,
  provider: null,
  model: null,
  keyHint: null,
  validatedAt: null,
};

describe("modelChoices", () => {
  it("offers platform users only available, priced models, costed against the default", () => {
    const choices = modelChoices(catalog, platformUser);
    expect(choices.byok).toBe(false);
    expect(choices.defaultId).toBe("gemini/lite");
    expect(
      choices.models.map((model) => [model.id, model.relativeCost]),
    ).toEqual([
      ["gemini/lite", 1],
      ["gemini/pro", 3],
    ]);
  });

  it("offers a BYOK writer every model of their own provider, with no credit cost", () => {
    const choices = modelChoices(catalog, {
      ...platformUser,
      active: true,
      provider: "anthropic",
      model: null,
    });
    expect(choices.byok).toBe(true);
    expect(choices.defaultId).toBe("anthropic/claude-haiku");
    expect(choices.models.map((model) => model.id)).toEqual([
      "anthropic/claude-haiku",
      "anthropic/claude-sonnet",
    ]);
    expect(choices.models.every((model) => model.relativeCost === null)).toBe(
      true,
    );
  });

  it("offers nothing before the catalog loads", () => {
    expect(modelChoices(undefined, platformUser).models).toEqual([]);
  });
});

describe("effectiveModel", () => {
  const choices = modelChoices(catalog, platformUser);

  it("keeps a pickable choice and drops one the platform no longer offers", () => {
    expect(effectiveModel("gemini/pro", choices)).toEqual({
      id: "gemini/pro",
      stale: false,
    });
    expect(effectiveModel("anthropic/claude-sonnet", choices)).toEqual({
      id: null,
      stale: true,
    });
    expect(effectiveModel(null, choices)).toEqual({ id: null, stale: false });
  });

  it("does not call a choice stale while the list is still loading", () => {
    const empty = modelChoices(undefined, platformUser);
    expect(effectiveModel("gemini/pro", empty)).toEqual({
      id: null,
      stale: false,
    });
  });
});

describe("matchModel", () => {
  const { models } = modelChoices(catalog, platformUser);

  it("matches an id, a bare model id, a label, or every typed word", () => {
    expect(matchModel("gemini/pro", models)?.id).toBe("gemini/pro");
    expect(matchModel("PRO", models)?.id).toBe("gemini/pro");
    expect(matchModel("Gemini Lite", models)?.id).toBe("gemini/lite");
    expect(matchModel("lite", models)?.id).toBe("gemini/lite");
  });

  it("refuses an ambiguous or unknown name rather than guessing", () => {
    expect(matchModel("gemini", models)).toBeNull();
    expect(matchModel("opus", models)).toBeNull();
    expect(matchModel("", models)).toBeNull();
  });
});

describe("formatting and labels", () => {
  it("formats relative cost compactly", () => {
    expect(formatRelativeCost(1)).toBe("1×");
    expect(formatRelativeCost(2.96)).toBe("3×");
    expect(formatRelativeCost(0.43)).toBe("0.4×");
    expect(formatRelativeCost(14.6)).toBe("15×");
    expect(formatRelativeCost(null)).toBeNull();
  });

  it("names the model a reply reports, bare or qualified", () => {
    const { models } = modelChoices(catalog, platformUser);
    expect(modelLabel("pro", models)).toBe("Gemini Pro");
    expect(modelLabel("gemini/lite", models)).toBe("Gemini Lite");
    expect(modelLabel("mock-editor", models)).toBe("mock-editor");
    expect(modelLabel("unknown", models)).toBeNull();
  });
});

describe("last-used model", () => {
  it("round-trips and survives a storage that throws", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    };
    writeLastModel(storage, "gemini/pro");
    expect(readLastModel(storage)).toBe("gemini/pro");
    writeLastModel(storage, null);
    expect(readLastModel(storage)).toBeNull();
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readLastModel(broken)).toBeNull();
  });
});
