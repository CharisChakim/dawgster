import { Crown } from "lucide-react";
import type { Look } from "@/commons/cat/look";
import type { AgentSummary } from "@nouride/wire";
import { AgentAvatar } from "@/commons/components/agents/AgentAvatar";
import { doingNow } from "@/commons/lib/agents";
import { cn } from "@/commons/lib/utils";

const DOT = { success: "bg-success", accent: "bg-accent", muted: "bg-base-content/30" } as const;

/**
 * Each agent as a chip: its portrait, its whole name, the crown on the orchestrator, and a dot for what it is doing, said in
 * words to whoever points at it or reads it aloud. Compact where a card each filled Home. A name too long for the
 * card's width breaks onto a second line, never cut short and never run past the card's edge.
 */
export function AgentChips({ agents, orchestrator, looks, selected, onSelect }: { selected: string; onSelect: (id: string) => void; agents: AgentSummary[]; orchestrator: string | null; looks: Map<string, Look> }) {
  return (
    <ul className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(min(100%,9.75rem),1fr))] gap-2">
      {agents.map((agent) => {
        const look = looks.get(agent.id);
        const now = doingNow(agent);
        const name = agent.displayName || agent.id;
        return (
          <li key={agent.id} className="min-w-0 max-w-full">
            <button type="button"
              data-pick-dog={agent.id}
              aria-pressed={selected === agent.id}
              aria-label={`${name}, ${now.words}`}
              onClick={() => onSelect(agent.id)}
              title={agent.headline ? `${name}: ${agent.headline}` : name}
              className="grid h-full w-full cursor-pointer text-left aria-pressed:border-secondary aria-pressed:bg-secondary/10 min-h-14 min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 rounded-2xl border border-base-content/[0.08] bg-base-100 py-2 px-2 @md:px-3 transition-colors hover:border-secondary/30 hover:bg-secondary/5"
            >
              {look && <AgentAvatar look={look} name={name} size="xs" className="row-span-2 rounded-full" />}
              <div className="flex min-w-0 items-center gap-1">
                <span className="min-w-0 text-sm font-semibold text-base-content [overflow-wrap:anywhere]">{name}</span>
              {agent.id === orchestrator && <Crown size={12} className="shrink-0 text-secondary" aria-label="Team lead" />}
              </div>
              <span className="flex items-center gap-1.5 text-xs text-base-content/75 [overflow-wrap:anywhere]">
                <span className={cn("size-2 shrink-0 rounded-full", DOT[now.tone])} aria-hidden="true" />
                {now.words}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
