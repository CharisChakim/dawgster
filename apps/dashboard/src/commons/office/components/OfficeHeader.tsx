import { AlarmClockOff, ChevronDown, ChevronUp, CircleHelp, Laptop, Moon, PawPrint, Sofa } from "lucide-react";
import type { AgentSummary } from "@nouride/wire";
import { statusOf } from "../lib/status";

const STATUSES = [
  ["waiting", CircleHelp, "waiting for you", "text-warning"],
  ["unavailable", AlarmClockOff, "unavailable", "text-error"],
  ["working", Laptop, "working", "text-success"],
  ["idle", Sofa, "idle", "text-base-content/70"],
  ["asleep", Moon, "asleep", "text-base-content/70"],
] as const;

export function OfficeHeader({ agents, mapId, expanded, toggle }: {
  agents: AgentSummary[];
  mapId: string;
  expanded: boolean;
  toggle: () => void;
}) {
  const states = agents.map((agent) => agent.activity?.unavailable && statusOf(agent) === "asleep" ? "unavailable" : statusOf(agent));
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 className="flex items-center gap-2 font-semibold">
        <PawPrint size={18} className="text-primary" aria-hidden /> Office
      </h2>
      <ul aria-label="In this office" className="order-last flex w-full flex-wrap gap-x-4 gap-y-2 text-xs font-medium sm:order-none sm:w-auto sm:flex-1">
        {STATUSES.map(([status, Icon, label, color]) => {
          const count = states.filter((state) => state === status).length;
          return count ? (
            <li key={status} className={`flex items-center gap-1.5 ${color}`}>
              <Icon size={15} aria-hidden />{count} {label}
            </li>
          ) : null;
        })}
      </ul>
      <button type="button" className="btn btn-sm btn-ghost gap-1" aria-expanded={expanded} aria-controls={mapId} onClick={toggle}>
        {expanded ? "Hide office" : "Show office"} <Chevron size={15} aria-hidden />
      </button>
    </div>
  );
}
