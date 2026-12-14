import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { ProviderMark } from "@/commons/components/providers/ProviderMark";
import { PopoverSheet } from "@/commons/components/ui/PopoverSheet";
import { api } from "@/commons/lib/api";
import { chatModels } from "@/commons/lib/model-kind";
import { cn } from "@/commons/lib/utils";
import { ModelPickerPanel } from "./ModelPickerPanel";

/** A new conversation's pick, kept by its page until the first message takes it. */
export interface FirstChoice {
  model?: string;
  effort?: string;
}

/** Null resets to the agent's default. A field left out stays as it is. */
type Change = { model?: string | null; effort?: string | null };

function changed(first: FirstChoice, change: Change): FirstChoice {
  const next = { ...first };
  if (change.model !== undefined) {
    if (change.model === null) delete next.model;
    else next.model = change.model;
  }
  if (change.effort !== undefined) {
    if (change.effort === null) delete next.effort;
    else next.effort = change.effort;
  }
  return next;
}

const LABEL = "Model and effort for this conversation";

export function ChatChoice({
  agentId,
  sessionId,
  first,
  onFirst,
  buttonClassName,
  iconOnly = false,
}: {
  agentId: string;
  sessionId: string | undefined;
  first: FirstChoice;
  onFirst: (next: FirstChoice) => void;
  buttonClassName: string;
  iconOnly?: boolean;
}) {
  const queryClient = useQueryClient();
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const key = ["chat-choices", sessionId ?? `agent:${agentId}`];
  const choices = useQuery({
    queryKey: key,
    queryFn: () => api.chatChoices(sessionId ? { session: sessionId } : { agent: agentId }),
    enabled: Boolean(sessionId || agentId),
    retry: false,
    staleTime: 30_000,
  });
  const view = choices.data;
  const cli = view?.cli;
  const listed = useQuery({
    queryKey: ["chat-models", agentId],
    queryFn: async () => {
      const result = await api.chatModels(agentId);
      // Let the query keep the last known list on a failed probe, including during a manual refresh.
      if (result.unavailable) throw new Error("Model list unavailable");
      return chatModels(result.models).map((value) => ({ value }));
    },
    enabled: open && Boolean(view?.model) && !cli,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const catalog = cli ? choices : listed;
  const options = useMemo(() => cli?.models ?? listed.data ?? [], [cli?.models, listed.data]);
  const pick = useMutation({
    mutationFn: (change: Change) => api.chooseInChat({ sessionId: sessionId!, ...change }),
    onSuccess: (answer, change) => {
      queryClient.setQueryData(key, answer);
      if (change.model !== undefined) setSearch("");
    },
  });
  // Older daemons and reverse proxies may return a payload without these fields.
  if (!view?.model || !view.effort || !Array.isArray(view.efforts)) return null;

  const model = (sessionId ? view.model.chosen : first.model) ?? view.model.own;
  const pickedEffort = sessionId ? view.effort.chosen : first.effort;
  const effort = pickedEffort ?? view.effort.own;
  const hasPick = Boolean((sessionId ? view.model.chosen : first.model) || pickedEffort);
  const effective = cli?.models.find((entry) => entry.value === model)?.name ?? (model || (cli ? `${cli.name}'s own` : "Agent default"));
  const label = [effective, effort].filter(Boolean).join(" · ");
  const close = () => setOpen(false);
  const show = () => {
    setSearch("");
    if (!pick.isPending) pick.reset();
    setOpen(true);
  };
  const choose = (change: Change) => {
    if (pick.isPending) return;
    if (sessionId) return pick.mutate(change);
    onFirst(changed(first, change));
    if (change.model !== undefined) setSearch("");
  };

  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={cn(
          buttonClassName,
          "min-w-0 shrink-0 border border-base-content/10 bg-base-content/[0.035] hover:border-base-content/20 focus-visible:outline-2 focus-visible:outline-primary",
          (open || hasPick) && "border-secondary/25 bg-secondary/10 text-secondary",
        )}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${LABEL}: ${label}`}
        title={`Model and effort: ${label}`}
        data-picked={hasPick ? "" : undefined}
        onClick={open ? close : show}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          if (!open) show();
        }}
      >
        {pick.isPending ? <LoaderCircle size={16} className="shrink-0 motion-safe:animate-spin" aria-hidden="true" /> : <ProviderMark mark={cli?.mark} size={16} />}
        {iconOnly ? null : (
          <>
            <span key={label} className="max-w-40 truncate text-xs font-semibold @max-2xl/head:hidden motion-safe:animate-fade">{label}</span>
            <ChevronDown size={13} className={cn("shrink-0 text-base-content/60 transition-transform @max-2xl/head:hidden", open && "rotate-180")} aria-hidden="true" />
          </>
        )}
      </button>
      <PopoverSheet open={open} onClose={close} anchor={anchor} label={LABEL} title="Choose model" width={408}>
        <ModelPickerPanel
          key={JSON.stringify([agentId, cli?.id])}
          agentId={agentId}
          view={view}
          current={model}
          pickedEffort={pickedEffort}
          options={options}
          search={search}
          onSearch={setSearch}
          loading={catalog.isFetching}
          failed={catalog.isError}
          checkedAt={catalog.dataUpdatedAt}
          onRefresh={() => void catalog.refetch()}
          onReset={hasPick ? () => choose({ model: null, effort: null }) : undefined}
          saving={pick.isPending}
          saveError={pick.error}
          onModel={(model) => choose({ model: model === view.model.own ? null : model })}
          onEffort={(effort) => choose({ effort })}
          onLeave={close}
        />
      </PopoverSheet>
    </>
  );
}
