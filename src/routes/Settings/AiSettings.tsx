import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
} from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthContext } from "@/contexts/AuthContext";
import { firestore } from "@novelsync/platform-auth/firestore";
import {
  deleteAiSettings,
  getAiProviderCatalog,
  getAiSettings,
  saveAiSettings,
  type AiProvider,
  type AiProviderCatalog,
  type AiSettingsSummary,
} from "@/cloudFunctions/aiSettings";
import {
  PLATFORM_AI_DAILY_LIMIT,
  getPlatformAiRemaining,
  getTodayPlatformAiUsage,
} from "@/config/aiQuota";
import { MODELS, PROVIDERS, type ProviderKey } from "@/config/aiProviders";
import { useAiCreditsQuery } from "@/hooks/queries/useCreditQueries";
import { FIELD_LABEL, Segmented, SettingsPanel } from "./SettingsPanel";

interface QuotaSnapshot {
  aiUsage: number;
  lastAiUsageDate: string;
}

const FALLBACK_CATALOG: AiProviderCatalog = {
  version: 1,
  providers: (Object.keys(PROVIDERS) as ProviderKey[]).map((id) => ({
    id,
    ...PROVIDERS[id],
    default_model: MODELS[id][0].value,
    models: MODELS[id].map((model) => ({
      id: model.value,
      label: model.label,
      description: "",
      tier: "standard",
      capabilities: ["text"],
    })),
  })),
};

const EMPTY_SETTINGS: AiSettingsSummary = {
  active: false,
  provider: null,
  model: null,
  keyHint: null,
  validatedAt: null,
};

const AiSettings = () => {
  const { user } = useAuthContext();
  const [catalog, setCatalog] = useState(FALLBACK_CATALOG);
  const [settings, setSettings] = useState<AiSettingsSummary>(EMPTY_SETTINGS);
  const [provider, setProvider] = useState<AiProvider>("gemini");
  const [model, setModel] = useState<string>("");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [removeState, setRemoveState] = useState<"idle" | "removing">("idle");
  const [message, setMessage] = useState("");
  // The key form stays closed until the writer asks for it.
  const [editing, setEditing] = useState(false);
  const [quotaSnapshot, setQuotaSnapshot] = useState<QuotaSnapshot | null>(
    null,
  );

  const providerEntry = useMemo(
    () =>
      catalog.providers.find((item) => item.id === provider) ??
      catalog.providers[0],
    [catalog, provider],
  );
  const effectiveAiUsage = quotaSnapshot?.aiUsage ?? user?.aiUsage;
  const effectiveLastAiUsageDate =
    quotaSnapshot?.lastAiUsageDate ?? user?.lastAiUsageDate;
  const usedToday = getTodayPlatformAiUsage(
    effectiveAiUsage,
    effectiveLastAiUsageDate,
  );
  const requestsRemaining = getPlatformAiRemaining(
    effectiveAiUsage,
    effectiveLastAiUsageDate,
  );
  const remainingPercent =
    PLATFORM_AI_DAILY_LIMIT > 0
      ? Math.max(
          0,
          100 - Math.round((usedToday / PLATFORM_AI_DAILY_LIMIT) * 100),
        )
      : 0;
  const hasSavedKeyForProvider =
    settings.active && settings.provider === provider;
  const automaticModel = providerEntry?.models.find(
    (item) => item.id === providerEntry.default_model,
  );
  const connectedProvider = catalog.providers.find(
    (item) => item.id === settings.provider,
  );
  const credits = useAiCreditsQuery(
    !loading && !settings.active ? user?.uid : undefined,
  );
  const isBusy = saveState === "saving" || removeState === "removing";
  const validatedAt = settings.validatedAt
    ? new Date(settings.validatedAt)
    : null;
  const validatedDate =
    validatedAt && !Number.isNaN(validatedAt.getTime())
      ? new Intl.DateTimeFormat(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        }).format(validatedAt)
      : null;

  useEffect(() => {
    let mounted = true;
    Promise.allSettled([getAiProviderCatalog(), getAiSettings()]).then(
      (results) => {
        if (!mounted) return;
        const [catalogResult, settingsResult] = results;
        const nextCatalog =
          catalogResult.status === "fulfilled"
            ? catalogResult.value
            : FALLBACK_CATALOG;
        const nextSettings =
          settingsResult.status === "fulfilled"
            ? settingsResult.value
            : EMPTY_SETTINGS;
        setCatalog(nextCatalog);
        setSettings(nextSettings);
        const nextProvider =
          nextSettings.provider ?? nextCatalog.providers[0]?.id ?? "gemini";
        setProvider(nextProvider);
        setModel(nextSettings.model ?? "");
        setLoading(false);
      },
    );
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    let mounted = true;
    getDoc(doc(firestore, "users", user.uid))
      .then((snapshot) => {
        if (!mounted || !snapshot.exists()) return;
        const data = snapshot.data();
        setQuotaSnapshot({
          aiUsage: typeof data.aiUsage === "number" ? data.aiUsage : 0,
          lastAiUsageDate:
            typeof data.lastAiUsageDate === "string"
              ? data.lastAiUsageDate
              : "",
        });
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [user?.uid]);

  const openForm = () => {
    setProvider(settings.provider ?? catalog.providers[0]?.id ?? "gemini");
    setModel(settings.model ?? "");
    setApiKey("");
    setSaveState("idle");
    setMessage("");
    setEditing(true);
  };

  const closeForm = () => {
    setEditing(false);
    setApiKey("");
    setSaveState("idle");
    setMessage("");
  };

  const selectProvider = (nextProvider: AiProvider) => {
    setProvider(nextProvider);
    setModel("");
    setApiKey("");
    setSaveState("idle");
    setMessage("");
  };

  const handleSave = async () => {
    if (!apiKey.trim() && !hasSavedKeyForProvider) {
      setSaveState("error");
      setMessage("Enter an API key for this provider.");
      return;
    }
    setSaveState("saving");
    setMessage("");
    try {
      await saveAiSettings({
        provider,
        apiKey: apiKey.trim() || undefined,
        model: model || null,
      });
      const next: AiSettingsSummary = {
        active: true,
        provider,
        model: model || null,
        keyHint: apiKey.trim() ? apiKey.trim().slice(-4) : settings.keyHint,
        validatedAt: new Date().toISOString(),
      };
      setSettings(next);
      setApiKey("");
      setEditing(false);
      setSaveState("saved");
      setMessage("Key verified and saved.");
    } catch (error) {
      setSaveState("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not save this provider.",
      );
    }
  };

  const handleRemove = async () => {
    setRemoveState("removing");
    setMessage("");
    try {
      await deleteAiSettings();
      setSettings(EMPTY_SETTINGS);
      setApiKey("");
      setSaveState("idle");
      setEditing(false);
      setMessage("Key removed. You're back on free credits.");
    } catch (error) {
      setSaveState("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not disconnect provider.",
      );
    } finally {
      setRemoveState("idle");
    }
  };

  const statusMessage = message && (
    <div
      role="status"
      aria-live="polite"
      className={`mt-4 flex items-start gap-2 font-ui text-xs ${saveState === "error" ? "text-ns-destructive" : "text-ns-success"}`}
    >
      {saveState === "error" ? (
        <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
      ) : (
        <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );

  const keyForm = (
    <div className="rounded-ns border border-ns-border p-5">
      <Segmented
        label="AI provider"
        value={provider}
        options={catalog.providers.map((item) => ({
          value: item.id,
          label: item.label,
        }))}
        onChange={selectProvider}
        disabled={isBusy}
      />

      <div className="mt-6 space-y-5">
        <label className="block" htmlFor="ai-provider-key">
          <span className={FIELD_LABEL}>API key</span>
          <div className="relative border-b border-ns-border transition-colors focus-within:border-ns-accent">
            <Input
              id="ai-provider-key"
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(event) => {
                setApiKey(event.target.value);
                setSaveState("idle");
                setMessage("");
              }}
              placeholder={
                hasSavedKeyForProvider
                  ? `Saved ••••${settings.keyHint ?? ""}. Leave blank to keep it.`
                  : `Paste your ${providerEntry?.label ?? "provider"} key`
              }
              className="h-10 rounded-none border-0 bg-transparent px-0 pr-9 font-mono text-[13px] shadow-none focus-visible:border-0 focus-visible:ring-0"
              autoComplete="off"
              disabled={isBusy}
            />
            <button
              type="button"
              onClick={() => setShowKey((value) => !value)}
              className="absolute inset-y-0 right-0 flex w-8 items-center justify-end text-ns-ink-muted transition-colors hover:text-ns-ink"
              aria-label={showKey ? "Hide API key" : "Show API key"}
            >
              {showKey ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </label>

        <label className="block" htmlFor="ai-provider-model">
          <span className={FIELD_LABEL}>Model</span>
          <div className="relative">
            <select
              id="ai-provider-model"
              value={model}
              onChange={(event) => {
                setModel(event.target.value);
                setSaveState("idle");
                setMessage("");
              }}
              disabled={isBusy}
              className="h-10 w-full appearance-none border-0 border-b border-ns-border bg-transparent px-0 pr-8 font-ui text-sm text-ns-ink outline-none transition-colors focus:border-ns-accent focus:ring-0 disabled:cursor-wait disabled:opacity-50 dark:[color-scheme:dark]"
            >
              <option value="">
                Recommended ·{" "}
                {automaticModel?.label ?? providerEntry?.default_model}
              </option>
              {providerEntry?.models.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-ns-ink-muted" />
          </div>
        </label>
      </div>

      {statusMessage}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 font-ui text-xs text-ns-ink-muted">
          <LockKeyhole className="h-3 w-3" />
          Encrypted. We never show it again.
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={closeForm}
            disabled={isBusy}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isBusy}
            className="gap-2 px-4"
          >
            {saveState === "saving" && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            )}
            {saveState === "saving" ? "Checking key…" : "Check and save"}
          </Button>
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <SettingsPanel title="AI writing help">
        <div className="h-28 animate-pulse rounded-ns bg-ns-surface" />
      </SettingsPanel>
    );
  }

  if (settings.active) {
    return (
      <SettingsPanel
        title="AI writing help"
        description="You're using your own key, so there are no credit or daily limits. Your provider bills you directly."
      >
        {editing ? (
          keyForm
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-ns border border-ns-border p-5">
              <div className="min-w-0">
                <p className="font-ui text-sm font-semibold text-ns-ink">
                  {connectedProvider?.label ?? settings.provider} key{" "}
                  <span className="font-mono font-normal text-ns-ink-secondary">
                    ••••{settings.keyHint ?? ""}
                  </span>
                </p>
                <p className="mt-1 font-ui text-xs text-ns-ink-muted">
                  Model:{" "}
                  {connectedProvider?.models.find(
                    (item) => item.id === settings.model,
                  )?.label ??
                    settings.model ??
                    "Recommended"}
                  {validatedDate && <> · Checked {validatedDate}</>}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleRemove}
                  disabled={isBusy}
                  className="text-ns-ink-muted hover:bg-transparent hover:text-ns-destructive"
                >
                  {removeState === "removing" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Remove"
                  )}
                </Button>
                <Button variant="outline" size="sm" onClick={openForm}>
                  Change
                </Button>
              </div>
            </div>
            {statusMessage}
          </>
        )}
      </SettingsPanel>
    );
  }

  return (
    <>
      <SettingsPanel
        title="AI writing help"
        description="Every account gets free credits for AI help, plus a daily request limit."
      >
        <dl className="grid gap-6 sm:grid-cols-2">
          <div>
            <dt className={FIELD_LABEL}>Credits left</dt>
            <dd className="font-heading text-3xl font-light tabular-nums text-ns-ink">
              {credits.isLoading
                ? "…"
                : credits.isError
                  ? "—"
                  : (credits.data?.availableCredits ?? 0).toLocaleString()}
            </dd>
            {credits.isError && (
              <dd className="mt-1 font-ui text-xs text-ns-ink-muted">
                Couldn't load your balance.
              </dd>
            )}
          </div>
          <div>
            <dt className={FIELD_LABEL}>Requests left today</dt>
            <dd className="font-heading text-3xl font-light tabular-nums text-ns-ink">
              {requestsRemaining}
              <span className="font-ui text-sm text-ns-ink-muted">
                {" "}
                of {PLATFORM_AI_DAILY_LIMIT}
              </span>
            </dd>
            <dd
              className="mt-2 h-0.5 overflow-hidden rounded-full bg-ns-border"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-ns-accent transition-[width] duration-500"
                style={{ width: `${remainingPercent}%` }}
              />
            </dd>
            <dd className="mt-2 font-ui text-xs text-ns-ink-muted">
              Resets at midnight UTC
            </dd>
          </div>
        </dl>
      </SettingsPanel>

      <SettingsPanel
        title="Use your own API key"
        description="Connect a Gemini, Anthropic or OpenAI key to write without credit or daily limits. Your provider bills you directly."
        meta={
          !editing && (
            <Button variant="outline" size="sm" onClick={openForm}>
              Add a key
            </Button>
          )
        }
      >
        {editing ? keyForm : statusMessage || null}
      </SettingsPanel>
    </>
  );
};

export default AiSettings;
