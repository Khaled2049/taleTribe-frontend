import { ChevronDown, Cpu } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  formatRelativeCost,
  type ModelChoices,
  type PickableModel,
} from "./assistantModels";

const TIER_LABELS: Record<string, string> = {
  economy: "Economy",
  fast: "Fast",
  balanced: "Balanced",
  quality: "Highest quality",
  reasoning: "Reasoning",
};

function costLabel(model: PickableModel, byok: boolean): string {
  if (byok) return "your key";
  const cost = formatRelativeCost(model.relativeCost);
  return cost ? `${cost} credits` : "";
}

function groupByTier(models: readonly PickableModel[]) {
  const groups: { tier: string; models: PickableModel[] }[] = [];
  for (const model of models) {
    const last = groups[groups.length - 1];
    if (last?.tier === model.tier) last.models.push(model);
    else groups.push({ tier: model.tier, models: [model] });
  }
  return groups;
}

/** The composer's model chip. `selectedId` null means the default model. */
export function AssistantModelPicker({
  choices,
  selectedId,
  onSelect,
  open,
  onOpenChange,
  disabled,
}: {
  choices: ModelChoices;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
}) {
  if (choices.models.length === 0) return null;
  const byId = new Map(choices.models.map((model) => [model.id, model]));
  const current = byId.get(selectedId ?? choices.defaultId ?? "");
  const defaultModel = choices.defaultId ? byId.get(choices.defaultId) : null;
  const cost = current ? costLabel(current, choices.byok) : "";

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        disabled={disabled}
        aria-label={`Model: ${current?.label ?? "default"}. Change model`}
        data-cy="assistant-model-picker"
        className="flex h-7 min-w-0 items-center gap-1.5 rounded-full border border-ns-border px-2.5 font-ui text-[11px] text-ns-ink-secondary transition-colors hover:border-ns-border-strong hover:text-ns-ink disabled:opacity-40"
      >
        <Cpu className="h-3 w-3 shrink-0" />
        <span className="truncate">{current?.label ?? "Default model"}</span>
        {cost && !choices.byok && (
          <span className="shrink-0 text-ns-ink-muted">· {cost}</span>
        )}
        <ChevronDown className="h-3 w-3 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="top"
        className="max-h-80 w-72 overflow-y-auto font-ui"
      >
        <DropdownMenuRadioGroup
          value={selectedId ?? ""}
          onValueChange={(value) => onSelect(value || null)}
        >
          <DropdownMenuRadioItem value="" data-cy="assistant-model-default">
            <span className="flex flex-col">
              <span className="text-xs text-ns-ink">Default</span>
              <span className="text-[10px] text-ns-ink-muted">
                {defaultModel?.label ?? "The platform's choice"}
              </span>
            </span>
          </DropdownMenuRadioItem>
          {groupByTier(choices.models).map((group) => (
            <div key={group.tier}>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-ns-ink-muted">
                {TIER_LABELS[group.tier] ?? group.tier}
              </DropdownMenuLabel>
              {group.models.map((model) => (
                <DropdownMenuRadioItem
                  key={model.id}
                  value={model.id}
                  data-cy={`assistant-model-${model.id}`}
                >
                  <span className="flex w-full items-baseline justify-between gap-3">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-xs text-ns-ink">
                        {model.label}
                      </span>
                      <span className="text-[10px] text-ns-ink-muted">
                        {model.providerLabel}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] text-ns-ink-muted">
                      {costLabel(model, choices.byok)}
                    </span>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </div>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
