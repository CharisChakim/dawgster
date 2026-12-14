import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pin, Search, SquarePen, X } from "lucide-react";
import { looksOf } from "@/commons/cat/look";
import { AgentAvatar } from "@/commons/components/agents/AgentAvatar";
import { doingNow, orchestratorFirst } from "@/commons/lib/agents";
import { isStrings, useKept } from "@/commons/hooks/use-kept";
import { useMe } from "@/commons/lib/session";
import { api } from "@/commons/lib/api";
import { cn } from "@/commons/lib/utils";

const action = "workspace-control grid size-8 shrink-0 place-items-center rounded-lg text-base-content/65 max-lg:size-11";

export function PackLinks() {
  const { data } = useQuery({ queryKey: ["status"], queryFn: api.status, staleTime: 30_000 });
  const actor = useMe().data?.actor;
  const [pins, keep] = useKept("dawgster.team.pins:" + actor, [], isStrings);
  const [query, search] = useState("");
  const [waiting, filter] = useState(false);
  if (!data?.agents.length) return null;
  const looks = looksOf(data.agents);
  const all = orchestratorFirst(data.agents, data.orchestrator);
  const needs = all.filter((a) => a.activity?.activity === "waiting");
  const term = query.trim().toLowerCase();
  const shown = (waiting ? needs : all).filter((a) =>
    !term || [a.id, a.displayName, a.headline].some((word) => word?.toLowerCase().includes(term)));
  const groups = [
    { title: "Pinned", rows: shown.filter((agent) => pins.includes(agent.id)) },
    { title: "Your team", rows: shown.filter((agent) => !pins.includes(agent.id)) },
  ];
  return (
    <nav aria-label="Agent conversations" className="flex min-h-0 flex-1 flex-col gap-3 px-2.5 pt-2">
      <div className="flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-base-content/10 bg-base-100/80 px-2.5 text-base-content/65 focus-within:ring-2 focus-within:ring-primary/40">
        <Search size={16} aria-hidden="true" />
        <input data-team-search="" aria-label="Find a teammate" placeholder="Find a teammate" value={query}
          onChange={(e) => search(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") search(""); }}
          className="min-w-0 flex-1 bg-transparent text-base text-base-content outline-none placeholder:text-base-content/65 lg:text-sm" />
        {query && <button type="button" aria-label="Clear search" onClick={() => search("")} className={action}><X size={14} /></button>}
      </div>
      <div className="flex shrink-0 items-center gap-1 px-0.5" role="group" aria-label="Filter team">
        {[false, true].map((value) => (
          <button key={String(value)} type="button" aria-pressed={waiting === value} onClick={() => filter(value)}
            className="workspace-control flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-base-content/70 aria-pressed:bg-base-content/[0.08] aria-pressed:text-base-content lg:min-h-8">
            {value ? "Needs you" : "All"}
            <span className={cn("tabular-nums", value && needs.length > 0 && "text-accent")}>{value ? needs.length : all.length}</span>
          </button>
        ))}
      </div>
      <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-1 pb-3">
        {groups.map(({ title, rows }) => rows.length ? (
          <section key={title} aria-label={title}>
            <h2 className="mb-1.5 px-1 text-xs font-semibold text-base-content/65">{title}</h2>
            {rows.map((agent) => {
              const name = agent.displayName || agent.id;
              const look = looks.get(agent.id);
              const now = doingNow(agent);
              const pinned = pins.includes(agent.id);
              return (
                <div key={agent.id} className="group flex min-h-14 items-center rounded-xl px-1 focus-within:bg-base-content/5 hover:bg-base-content/5">
                  <Link data-pack-chat={agent.id} to="/chat" search={{ agent: agent.id, history: true }}
                    aria-label={`Chat history with ${name}, ${now.words}`} title={`${name} · ${now.words} · Chat history`}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-lg">
                    <span className="relative shrink-0">
                      {look && <AgentAvatar look={look} size="sm" name={name} className="rounded-full" />}
                      <span aria-hidden="true" className={cn("absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-base-200",
                        now.tone === "accent" ? "bg-accent" : now.tone === "success" ? "bg-success" : "bg-base-content/45")} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{name}</span>
                      <span className={cn("block truncate text-xs", now.tone === "accent" ? "text-accent" : "text-base-content/70")}>{now.words}</span>
                    </span>
                  </Link>
                  <button type="button" className={cn(action, pinned ? "text-primary" : "[@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100")}
                    aria-pressed={pinned} data-pack-pin={agent.id} aria-label={`${pinned ? "Unpin" : "Pin"} ${name}`} title={pinned ? "Unpin" : "Pin"}
                    onClick={() => keep((list) => pinned ? list.filter((id) => id !== agent.id) : [...list, agent.id])}>
                    <Pin size={14} fill={pinned ? "currentColor" : "none"} />
                  </button>
                  <Link className={action} data-pack-new={agent.id} to="/chat" search={{ agent: agent.id }}
                    aria-label={`New chat with ${name}`} title={`New chat with ${name}`}><SquarePen size={16} /></Link>
                </div>
              );
            })}
          </section>
        ) : null)}
        {!shown.length && <p className="px-1 text-sm text-base-content/70">{term ? "No matches" : "Everyone is up to date."}</p>}
      </div>
    </nav>
  );
}
