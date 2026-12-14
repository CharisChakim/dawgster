import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronDown, History, MessageSquarePlus } from "lucide-react";
import type { AgentSummary } from "@nouride/wire";
import { Mascot } from "@/commons/components/brand/Mascot";
import { DogPortrait } from "@/commons/cat/DogPortrait";
import { looksOf } from "@/commons/cat/look";
import { useKept } from "@/commons/hooks/use-kept";
import { agentModel, doingNow } from "@/commons/lib/agents";
import { Range } from "./Range";
import { AgentChips } from "./YourAgents";

export function greetingAt(hour: number): { words: string; night: boolean } {
  if (hour >= 5 && hour < 12) return { words: "Good morning", night: false };
  if (hour >= 12 && hour < 18) return { words: "Good afternoon", night: false };
  if (hour >= 18 && hour < 22) return { words: "Good evening", night: false };
  return { words: "Good night", night: true };
}

export function Hero({ name, line, hour = new Date().getHours() }: { name: string; line: string; hour?: number }) {
  const { words, night } = greetingAt(hour);
  return (
    <header className="flex min-w-0 items-center gap-3 sm:gap-4">
      <Mascot pose={night ? "goodNight" : "waving"} decorative className="w-14 shrink-0 sm:w-16" />
      <div className="min-w-0 space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-base-content [overflow-wrap:anywhere] sm:text-3xl">
          {words}{name ? `, ${name}` : ""}
        </h1>
        {line && <p className="text-pretty text-sm text-base-content/75">{line}</p>}
      </div>
    </header>
  );
}

export function Pack({ agents, orchestrator, actor }: { agents: AgentSummary[]; orchestrator: string | null; actor: string }) {
  const [picked, setPicked] = useKept("dawgster-home-agent:" + actor, "", (v): v is string => typeof v === "string");
  const agent = agents.find((one) => one.id === picked) ?? agents[0];
  const looks = looksOf(agents);
  const name = agent?.displayName || agent?.id;
  const look = agent && looks.get(agent.id);
  return (
    <section aria-label="Your agents" className="@container min-w-0 space-y-3">
      <div className="pack-scene relative isolate overflow-hidden rounded-3xl">
        <Range night={greetingAt(new Date().getHours()).night} />
        {agent ? (
          <div className="relative grid grid-cols-[minmax(0,1fr)_32%] items-center gap-x-2 gap-y-5 p-5 @md:p-7">
            <div className="min-w-0 space-y-2 [overflow-wrap:anywhere]">
              <p className="text-sm font-semibold text-[var(--pack-note)]">{doingNow(agent).words}</p>
              <div className="relative flex w-fit max-w-full items-center gap-1.5 rounded-lg focus-within:ring-2 focus-within:ring-current">
                <h2 className="min-w-0 text-3xl font-extrabold tracking-tight @md:text-5xl">{name}</h2>
                {agents.length > 1 && <>
                  <ChevronDown size={23} className="hidden shrink-0 lg:block" aria-hidden="true" />
                  <select aria-label="Switch featured agent" value={agent.id} onChange={(event) => setPicked(event.target.value)}
                    className="absolute inset-0 hidden size-full min-h-10 cursor-pointer opacity-0 lg:block">
                    {agents.map((one) => <option key={one.id} value={one.id}>{one.displayName || one.id}</option>)}
                  </select>
                </>}
              </div>
              {agent.headline && <p className="text-sm font-medium @md:text-base">{agent.headline}</p>}
              <p className="text-xs opacity-80">{agentModel(agent)}</p>
            </div>
            <Link to="/agents/$agentId" params={{ agentId: agent.id }} aria-label={`Open ${name}’s profile`}
              className="w-full max-w-48 justify-self-center rounded-2xl @lg:row-span-2">
              {look && <DogPortrait look={look} label={name ?? agent.id} animate />}
            </Link>
            <div className="col-span-2 flex flex-wrap items-center gap-1 @md:gap-2 @lg:col-span-1">
              <Link data-start-chat="" to="/chat" search={{ agent: agent.id }} className="btn min-h-11 gap-1 border-0 px-2 text-sm @md:gap-2 @md:px-4 bg-[var(--pack-ink)] text-white hover:bg-[var(--pack-hover)]">
                <MessageSquarePlus size={16} aria-hidden="true" /> New chat
              </Link>
              <Link data-agent-history="" to="/chat" search={{ agent: agent.id, history: true }} className="btn min-h-11 gap-1 border-0 px-2 text-sm @md:gap-2 @md:px-4 bg-white/75 text-[var(--pack-ink)] hover:bg-white">
                <History size={16} aria-hidden="true" /> History
              </Link>
              <Link to="/agents/$agentId" params={{ agentId: agent.id }} className="inline-flex min-h-11 items-center gap-1 rounded-xl px-1 text-sm @md:px-2 font-semibold hover:underline">
                Profile <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : <Link to="/agents" className="relative inline-flex items-center gap-2 p-6 font-semibold">Open the Office <ArrowUpRight size={16} /></Link>}
      </div>
      <div className="space-y-2 lg:hidden">
      <h3 className="text-sm font-semibold">Your agents</h3>
      {agent && <AgentChips agents={agents} orchestrator={orchestrator} looks={looks} selected={agent.id} onSelect={setPicked} />}
      </div>
    </section>
  );
}
