import { Link } from "@tanstack/react-router";
import { Activity, ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/commons/lib/api";
import { healthWarnings } from "@/commons/lib/health-warnings";
import { cn } from "@/commons/lib/utils";

export function BoxCard({ admin }: { admin: boolean }) {
  const health = useQuery({ queryKey: ["health"], queryFn: api.health, staleTime: 60_000 });
  const warnings = health.data ? healthWarnings(health.data).length : 0;
  const well = health.data?.status === "ok" && warnings === 0;
  const to = warnings > 0 || !admin ? "/" : "/system";
  const words = !health.data ? "Connecting" : well ? "Running well" : health.data.status === "starting" ? "Starting" : warnings > 0 ? `${warnings} to look at` : "Not quite well";
  return (
    <Link to={to} className="workspace-control flex min-h-11 items-center gap-2.5 rounded-xl border border-base-content/[0.08] px-2">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-base-content/[0.055] text-base-content/75">
        <Activity size={16} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold">Runtime</span>
        <span className="flex items-center gap-1.5 text-xs text-base-content/70">
          <span className={cn("status size-1.5 shrink-0 rounded-full", !health.data ? "status-neutral" : well ? "status-success" : "status-warning")} aria-hidden="true" />
          {words}
        </span>
      </span>
      <ChevronRight size={14} className="shrink-0 text-base-content/50" aria-hidden="true" />
    </Link>
  );
}
