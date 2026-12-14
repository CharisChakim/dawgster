import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Check, PawPrint, Plus, RefreshCw, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import type { ChatChoices } from "@nouride/wire";
import { ProviderMark } from "@/commons/components/providers/ProviderMark";
import { ErrorNote } from "@/commons/components/ui/ui";
import { cn } from "@/commons/lib/utils";

type ModelOption = { value: string; name?: string };
type Row = { value: string; label: string; custom?: boolean };

interface PanelProps {
  agentId: string;
  view: ChatChoices;
  current: string;
  pickedEffort: string | undefined;
  options: ModelOption[];
  search: string;
  onSearch: (search: string) => void;
  loading: boolean;
  failed: boolean;
  checkedAt: number;
  onRefresh: () => void;
  onReset: (() => void) | undefined;
  saving: boolean;
  saveError: unknown;
  onModel: (value: string) => void;
  onEffort: (value: string | null) => void;
  onLeave: () => void;
}

/** Compare consecutive successful reads in this picker. A first listing has no baseline. */
function useAdditions(options: ModelOption[], checkedAt: number) {
  const last = useRef<Set<string> | null>(null);
  const [added, setAdded] = useState(() => new Set<string>());
  useEffect(() => {
    if (!checkedAt) return;
    const before = last.current;
    const ids = new Set(options.map(({ value }) => value));
    last.current = ids;
    setAdded(new Set(before?.size ? [...ids].filter((id) => !before.has(id)) : []));
  }, [options, checkedAt]);
  return added;
}

/** Keep both pinned choices available if the catalog has removed them or could not load. */
function matchingModels(options: ModelOption[], own: string, current: string, fallback: string, text: string, added: Set<string>): Row[] {
  const catalog = new Map(options.map(({ value, name }) => [value, name || value]));
  const values = new Set([own, current, ...added, ...catalog.keys()]);
  const query = text.toLowerCase();
  const matching: Row[] = [];
  for (const value of values) {
    // These reserved IDs reset the choice on the server. Never offer a second row for the same action.
    if (value !== own && (value === "default" || value === "reset" || !value)) continue;
    if (value !== own && value !== current && !catalog.has(value)) continue;
    const label = catalog.get(value) || value || fallback;
    if (label.toLowerCase().includes(query) || value.toLowerCase().includes(query)) matching.push({ value, label });
  }
  const custom = /^[^\s]{1,200}$/.test(text) && text !== "default" && text !== "reset" &&
    !matching.some(({ value, label }) => value.toLowerCase() === query || label.toLowerCase() === query);
  if (custom) matching.push({ value: text, label: `Use ${text}`, custom: true });
  return matching;
}

function ModelRow({ row, mark, selected, isDefault, added }: {
  row: Row;
  mark: NonNullable<ChatChoices["cli"]>["mark"];
  selected: boolean;
  isDefault: boolean;
  added: boolean;
}) {
  return (
    <>
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-[11px]", selected ? "bg-base-100 shadow-sm" : "bg-base-content/[0.045]")}>
        {row.custom ? <Plus size={16} aria-hidden="true" /> : <ProviderMark mark={mark} size={17} />}
      </span>
      <span className="min-w-0 flex-1" title={row.value || row.label}>
        <span className="block font-medium leading-snug [overflow-wrap:anywhere]">{row.label}</span>
        {row.custom ? <span className="block text-xs text-base-content/70">Unlisted ID</span> : null}
        {!row.custom && row.value && row.label !== row.value && row.value !== "default" ? (
          <span className="block font-mono text-[11px] text-base-content/65 [overflow-wrap:anywhere]">{row.value}</span>
        ) : null}
      </span>
      {isDefault ? <span className="shrink-0 text-xs font-medium text-base-content/70">Default</span> : added ? (
        <span className="badge badge-sm badge-soft badge-success shrink-0 font-mono" title="Added since the previous list">New</span>
      ) : null}
      {selected ? <span className="grid size-5 shrink-0 place-items-center rounded-full bg-secondary text-secondary-content"><Check size={13} strokeWidth={2.6} aria-hidden="true" /></span> : null}
    </>
  );
}

function Effort({ view, pickedEffort, onEffort, onReset, saving, saveError }: PanelProps) {
  const effort = pickedEffort ?? "";
  return (
    <div className="shrink-0 space-y-1.5 border-t border-base-content/10 bg-base-content/[0.025] px-4 py-3 [overflow-wrap:anywhere]">
      <label className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
        <span className="flex min-w-0 items-center gap-2"><SlidersHorizontal size={15} className="shrink-0 text-base-content/65" aria-hidden="true" /> Reasoning effort</span>
        <select
          aria-label="Reasoning effort"
          className="select select-sm min-h-11 w-auto min-w-0 flex-1 basis-40 truncate rounded-xl border-base-content/10 bg-base-100 text-base font-normal md:min-h-9 md:text-sm"
          value={effort}
          onChange={(event) => onEffort(event.target.value || null)}
          disabled={saving}
        >
          <option value="">{view.effort.own ? `Agent default (${view.effort.own})` : "Agent default"}</option>
          {effort && !view.efforts.includes(effort) ? <option value={effort} disabled>{effort}</option> : null}
          {view.efforts.map((level) => <option key={level} value={level}>{level}</option>)}
        </select>
      </label>
      <div className="flex items-center justify-between gap-2">
        <p role="status" className="text-xs text-base-content/70">{saving ? "Saving…" : "Changes apply from the next message in this chat."}</p>
        {onReset ? (
          <button type="button" className="btn btn-ghost btn-sm min-h-10 shrink-0 gap-1.5 rounded-lg px-2 text-xs text-secondary" aria-label="Restore agent defaults" disabled={saving} onClick={onReset}>
            <RotateCcw size={14} aria-hidden="true" />Reset
          </button>
        ) : null}
      </div>
      {view.effort.refusedBy && effort ? <p className="text-xs text-warning">{view.effort.refusedBy} did not take {effort}, so it is asked for none.</p> : null}
      <ErrorNote error={saveError} />
    </div>
  );
}

export function ModelPickerPanel(props: PanelProps) {
  const { agentId, view, current, options, search, onSearch, loading, failed, checkedAt, onRefresh, saving, onModel, onLeave } = props;
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const activeRow = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const text = search.trim();
  const cli = view.cli;
  const added = useAdditions(options, checkedAt);
  const rows = matchingModels(options, view.model.own, current, cli ? `${cli.name}'s own` : "Agent default", text, added);
  const highlighted = rows.findIndex((row) => row.value === active);
  const refresh = cli ? "Reload session models" : "Refresh models";
  const source = cli ? "Last session" : "Provider list";
  const readAt = checkedAt ? new Date(checkedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : null;

  useEffect(() => {
    if (highlighted >= 0) activeRow.current?.scrollIntoView?.({ block: "nearest" });
  }, [highlighted]);

  const select = (row: Row) => {
    if (saving) return;
    setActive(null);
    if (!row.custom && current === row.value) onSearch("");
    else onModel(row.value);
  };
  const navigate = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || rows.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const next = highlighted < 0 ? (direction > 0 ? 0 : rows.length - 1) : (highlighted + direction + rows.length) % rows.length;
      setActive(rows[next]!.value);
    } else if (event.key === "Enter") {
      event.preventDefault();
      // A partial search also has a "Use as typed" row. Enter prefers the listed match unless that row was highlighted.
      const exact = rows.find((row) => !row.custom && row.value === text) ?? rows.find((row) => row.label.toLowerCase() === text.toLowerCase());
      const choice = rows[highlighted] ?? (text ? exact ?? rows[0] : undefined);
      if (choice) select(choice);
    }
  };

  return (
    <div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain [scrollbar-width:thin]">
      <div className="shrink-0 space-y-2.5 px-4 pt-2 pb-2.5 md:pt-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex shrink-0 items-center gap-2 font-display text-base font-semibold tracking-tight max-md:sr-only">
            <PawPrint size={17} className="text-secondary" aria-hidden="true" /> Choose model
          </h2>
          <span className="inline-flex min-w-0 items-center gap-2 text-sm font-medium text-base-content/80" title={cli?.name}>
            <ProviderMark mark={cli?.mark} size={16} />
            <span className="truncate">{cli?.name ?? "Agent provider"}</span>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="input h-11 min-w-0 flex-1 gap-2 rounded-[14px] border-base-content/10 bg-base-content/[0.035] pr-1 shadow-none focus-within:border-primary/60">
            <Search size={16} className="shrink-0 text-base-content/60" aria-hidden="true" />
            <input
              ref={input} type="text" role="combobox" aria-label="Search models" aria-autocomplete="list"
              aria-controls={`${id}-models`} aria-expanded="true"
              aria-activedescendant={highlighted >= 0 ? `${id}-model-${highlighted}` : undefined}
              autoComplete="off" spellCheck={false} className="min-w-0 text-base md:text-sm"
              placeholder="Search or enter an ID" value={search}
              onChange={(event) => { setActive(null); onSearch(event.target.value); }}
              onKeyDown={navigate}
            />
            {search ? (
              <button type="button" aria-label="Clear search" className="btn btn-square btn-ghost size-9 rounded-lg" onClick={() => { setActive(null); onSearch(""); input.current?.focus(); }}>
                <X size={16} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <button type="button" aria-label={refresh} title={refresh} disabled={loading || saving} onClick={onRefresh} className="btn btn-ghost btn-square size-11 rounded-[14px] border-base-content/10 bg-base-100">
            <RefreshCw size={16} aria-hidden="true" className={cn(loading && "motion-safe:animate-spin")} />
          </button>
        </div>
        <div className="flex min-h-5 items-center justify-between gap-2 text-xs text-base-content/70" role="status">
          {loading ? "Loading models…" : failed ? (
            <>
              <span>Couldn't load models.{options.length > 0 ? " Showing the last list." : ""}</span>
              <button type="button" className="btn btn-ghost btn-xs min-h-8 text-secondary" onClick={onRefresh} disabled={saving}>Retry</button>
            </>
          ) : (
            <>
              <span>{source}{!cli && readAt ? ` · ${readAt}` : ""}</span>
              {added.size > 0 ? <span className="font-medium text-success">{added.size} new</span> : null}
            </>
          )}
        </div>
      </div>

      <div className="max-h-72 min-h-16 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:thin]" aria-busy={loading || saving}>
        <div id={`${id}-models`} role="listbox" aria-label="Models" className="space-y-0.5">
          {rows.map((row, index) => {
            const selected = !row.custom && current === row.value;
            const isDefault = !row.custom && row.value === view.model.own;
            const isNew = !row.custom && added.has(row.value);
            return (
              <button
                key={`${row.custom ? "custom" : "model"}:${row.value}`}
                ref={index === highlighted ? activeRow : null}
                id={`${id}-model-${index}`} type="button" role="option"
                aria-label={row.label} aria-selected={selected}
                aria-description={isDefault ? "Agent default" : isNew ? "New model" : row.custom ? "Unlisted ID" : undefined}
                tabIndex={-1} disabled={saving}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(row)}
                className={cn(
                  "flex min-h-12 w-full items-center gap-2.5 rounded-[14px] px-2.5 py-2 text-left text-sm hover:bg-base-content/[0.06] disabled:opacity-60",
                  selected && "bg-secondary/10 ring-1 ring-inset ring-secondary/15 hover:bg-secondary/15",
                  highlighted === index && "ring-2 ring-inset ring-primary/75",
                )}
              >
                <ModelRow row={row} mark={cli?.mark} selected={selected} isDefault={isDefault} added={isNew} />
              </button>
            );
          })}
        </div>
        {!loading && !failed && rows.length === 0 ? <p role="status" className="px-3 py-2 text-xs text-base-content/70">No models match this search.</p> : null}
        {!text && !loading && !failed && options.length === 0 ? (
          <p className="px-3 py-2 text-xs text-base-content/70 [overflow-wrap:anywhere]">
            {cli ? <>{cli.name} hasn’t listed any models yet. <Link to="/agents/$agentId/cli" params={{ agentId }} className="link link-secondary" onClick={onLeave}>Set up {cli.name}</Link></> : "The provider did not report a model list."}
          </p>
        ) : null}
      </div>
      <Effort {...props} />
    </div>
  );
}
