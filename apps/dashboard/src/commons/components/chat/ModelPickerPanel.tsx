import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Check, LoaderCircle, Plus, Search, SlidersHorizontal } from "lucide-react";
import type { ChatChoices } from "@nouride/wire";
import { ProviderMark } from "@/commons/components/providers/ProviderMark";
import { ErrorNote } from "@/commons/components/ui/ui";
import { cn } from "@/commons/lib/utils";

type ModelOption = { value: string; name?: string };
type Row = { value: string; label: string; custom?: boolean };

/** Keep the default and the active model visible when a catalog has removed them or could not load. */
function matchingModels(options: ModelOption[], own: string, current: string, fallback: string, text: string): Row[] {
  const catalog = new Map(options.map(({ value, name }) => [value, name || value]));
  const values = new Set([own, current, ...catalog.keys()]);
  const query = text.toLowerCase();
  const rows = Array.from(values, (value) => ({ value, label: catalog.get(value) || value || fallback }));
  const matching: Row[] = rows.filter(({ label, value }) => label.toLowerCase().includes(query) || value.toLowerCase().includes(query));
  // A typed ID on its own is never a selection, and a provider display name is not a model ID.
  const custom = /^[^\s]{1,200}$/.test(text) && text !== "default" && text !== "reset" &&
    !matching.some(({ value, label }) => value === text || label.toLowerCase() === query);
  if (custom) matching.push({ value: text, label: `Use ${text}`, custom: true });
  return matching;
}

interface PanelProps {
  agentId: string;
  view: ChatChoices;
  current: string;
  pickedEffort: string | undefined;
  options: ModelOption[];
  search: string;
  onSearch: (search: string) => void;
  loading: boolean;
  retry: (() => void) | undefined;
  saving: boolean;
  saveError: unknown;
  onModel: (value: string) => void;
  onEffort: (value: string | null) => void;
  onLeave: () => void;
}

export function ModelPickerPanel({ agentId, view, current, pickedEffort, options, search, onSearch, loading, retry, saving, saveError, onModel, onEffort, onLeave }: PanelProps) {
  const id = useId();
  const activeRow = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(-1);
  const text = search.trim();
  const cli = view.cli;
  const rows = matchingModels(options, view.model.own, current, cli ? `${cli.name}'s own` : "Agent default", text);
  const highlighted = active >= 0 && active < rows.length ? active : -1;
  const effort = pickedEffort ?? "";

  useEffect(() => {
    if (highlighted >= 0) activeRow.current?.scrollIntoView?.({ block: "nearest" });
  }, [highlighted]);

  const select = (row: Row) => {
    if (saving) return;
    setActive(-1);
    if (!row.custom && current === row.value) onSearch("");
    else onModel(row.value);
  };
  const navigate = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || rows.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      setActive(highlighted < 0 ? (direction > 0 ? 0 : rows.length - 1) : (highlighted + direction + rows.length) % rows.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const choice = rows[highlighted] ?? (text ? rows[0] : undefined);
      if (choice) select(choice);
    }
  };

  return (
    <div className="flex min-h-0 flex-col">
      <div className="space-y-3 px-3.5 pt-2 pb-2.5 md:pt-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-medium tracking-tight max-md:sr-only">Choose model</h2>
          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-lg bg-base-content/[0.06] px-2 py-1 text-xs font-medium text-base-content/75" title={cli?.name}>
            <ProviderMark mark={cli?.mark} size={14} />
            <span className="truncate">{cli?.name ?? "Agent provider"}</span>
          </span>
        </div>
        <label className="input h-10 w-full gap-2 rounded-xl border-base-content/10 bg-base-content/[0.035] shadow-none focus-within:border-primary/60">
          <Search size={16} className="shrink-0 text-base-content/55" aria-hidden="true" />
          <input
            type="text"
            role="combobox"
            aria-label="Search models"
            aria-autocomplete="list"
            aria-controls={`${id}-models`}
            aria-expanded="true"
            aria-activedescendant={highlighted >= 0 ? `${id}-model-${highlighted}` : undefined}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 text-base md:text-sm"
            placeholder="Search models or enter an ID"
            value={search}
            onChange={(event) => { setActive(-1); onSearch(event.target.value); }}
            onKeyDown={navigate}
          />
        </label>
      </div>

      <div className="min-h-16 max-h-64 overflow-y-auto overscroll-contain px-1.5 pb-1.5 [scrollbar-width:thin]" aria-busy={loading || saving}>
        <div id={`${id}-models`} role="listbox" aria-label="Models" className="space-y-0.5">
          {rows.map((row, index) => {
            const selected = !row.custom && current === row.value;
            const isDefault = !row.custom && row.value === view.model.own;
            return (
              <button
                key={`${row.custom ? "custom" : "model"}:${row.value}`}
                ref={index === highlighted ? activeRow : null}
                id={`${id}-model-${index}`}
                type="button"
                role="option"
                aria-label={row.label}
                aria-selected={selected}
                tabIndex={-1}
                disabled={saving}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(row)}
                className={cn(
                  "flex min-h-11 w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-base-content/[0.06] disabled:opacity-60",
                  selected && "bg-primary/10",
                  highlighted === index && "ring-1 ring-inset ring-primary/65",
                )}
              >
                {row.custom ? <Plus size={16} className="shrink-0 text-base-content/65" aria-hidden="true" /> : <ProviderMark mark={cli?.mark} size={16} />}
                <span className="min-w-0 flex-1" title={row.value || row.label}>
                  <span className="block truncate font-medium">{row.label}</span>
                  {!row.custom && row.value && row.label !== row.value ? <span className="block truncate font-mono text-[11px] text-base-content/65">{row.value}</span> : null}
                </span>
                {isDefault ? <span className="shrink-0 rounded-md bg-base-content/[0.07] px-1.5 py-0.5 text-[11px] text-base-content/75">Default</span> : null}
                {selected ? <Check size={16} strokeWidth={2.3} className="shrink-0 text-secondary" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
        {loading ? <p role="status" className="flex items-center gap-2 px-3 py-2 text-xs text-base-content/65"><LoaderCircle size={14} className="motion-safe:animate-spin" aria-hidden="true" /> Loading models…</p> : null}
        {retry ? (
          <div className="flex items-center gap-2 px-3 py-1 text-xs text-base-content/75">
            <span role="status">Couldn't load models.</span>
            <button type="button" className="btn btn-ghost btn-xs min-h-8" onClick={retry} disabled={loading}>Retry</button>
          </div>
        ) : null}
        {!loading && !retry && rows.length === 0 ? <p role="status" className="px-3 py-2 text-xs text-base-content/65">No models match this search.</p> : null}
        {!text && !loading && !retry && options.length === 0 ? (
          <p className="px-3 py-2 text-xs text-base-content/65">
            {cli ? <>{cli.name} reports its models after its first answer. <Link to="/agents/$agentId/cli" params={{ agentId }} className="link link-secondary" onClick={onLeave}>Set up {cli.name}</Link></> : "The provider did not report a model list."}
          </p>
        ) : null}
      </div>

      <div className="space-y-2 border-t border-base-content/10 bg-base-content/[0.025] px-3.5 py-2.5">
        <label className="flex items-center justify-between gap-2 text-xs font-medium">
          <span className="flex min-w-0 items-center gap-2"><SlidersHorizontal size={15} className="shrink-0 text-base-content/65" aria-hidden="true" /> Reasoning effort</span>
          <select
            aria-label="Reasoning effort"
            className="select select-sm min-h-9 max-w-[56%] rounded-lg border-base-content/10 bg-base-100 text-sm"
            value={effort}
            onChange={(event) => onEffort(event.target.value || null)}
            disabled={saving}
          >
            <option value="">{view.effort.own ? `Agent default (${view.effort.own})` : "Agent default"}</option>
            {effort && !view.efforts.includes(effort) ? <option value={effort} disabled>{effort}</option> : null}
            {view.efforts.map((level) => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
        <p role={saving ? "status" : undefined} className="text-xs text-base-content/65">{saving ? "Saving…" : "Changes apply from the next message in this chat."}</p>
        {view.effort.refusedBy && effort ? <p className="text-xs text-warning">{view.effort.refusedBy} did not take {effort}, so it is asked for none.</p> : null}
        <ErrorNote error={saveError} />
      </div>
    </div>
  );
}
