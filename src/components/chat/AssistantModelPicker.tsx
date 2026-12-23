import { ChevronDown, Cpu, KeyRound } from "lucide-react";
import { Link } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { settingsPath } from "@/routes/Settings/paths";
import type { ModelChoices, PickableModel } from "./assistantModels";

/** Models grouped under their provider, in the order providers first appear. */
function groupByProvider(models: readonly PickableModel[]) {
  const groups = new Map<string, PickableModel[]>();
  for (const model of models) {
    const group = groups.get(model.providerLabel);
    if (group) group.push(model);
    else groups.set(model.providerLabel, [model]);
  }
  return [...groups].map(([provider, items]) => ({ provider, models: items }));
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
          {groupByProvider(choices.models).map((group) => (
            <div key={group.provider}>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[10px] uppercase tracking-wide text-ns-ink-muted">
                {group.provider}
              </DropdownMenuLabel>
              {group.models.map((model) => (
                <DropdownMenuRadioItem
                  key={model.id}
                  value={model.id}
                  data-cy={`assistant-model-${model.id}`}
                >
                  <span className="truncate text-xs text-ns-ink">
                    {model.label}
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </div>
          ))}
        </DropdownMenuRadioGroup>
        {!choices.byok && (
          <>
            <DropdownMenuSeparator />
            {/* Platform credits cover only the models above; the rest of the
                catalog runs on the writer's own key. */}
            <DropdownMenuItem asChild>
              <Link
                to={settingsPath("ai")}
                data-cy="assistant-model-byok-hint"
                className="flex items-start gap-2"
              >
                <KeyRound className="mt-0.5 h-3 w-3 shrink-0 text-ns-ink-muted" />
                <span className="text-[11px] leading-snug text-ns-ink-secondary">
                  Want Claude, GPT or other Gemini models? Add your own API key
                </span>
              </Link>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
