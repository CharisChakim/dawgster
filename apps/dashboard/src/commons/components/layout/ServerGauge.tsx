import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Gauge } from "lucide-react";
import { isBoolean, useKept } from "@/commons/hooks/use-kept";
import { api } from "@/commons/lib/api";

const KEY = "dawgster-show-load";

function Ring({ r, value }: { r: number; value: number | null }) {
  if (value === null) return null;
  const tone = value >= 90 ? "text-error" : value >= 75 ? "text-warning" : r === 17 ? "text-secondary" : "text-success";
  return (
    <g fill="none" strokeWidth="3" className={tone}>
      <circle cx="21" cy="21" r={r} className="stroke-base-content/10" />
      <circle cx="21" cy="21" r={r} stroke="currentColor" pathLength="100" strokeDasharray={value + " 100"} strokeLinecap="round" />
    </g>
  );
}

/** Mounted only for administrators. No polling in a hidden tab. */
export function ServerGauge() {
  const [pinned] = useKept(KEY, false, isBoolean);
  const system = useQuery({ queryKey: ["system"], queryFn: api.system, staleTime: 10_000, refetchInterval: 15_000, retry: false });
  const memory = system.data?.memory;
  const cpu = system.data?.hostCpuPercent ?? null;
  const ram = memory?.totalBytes && memory.usedBytes != null ? Math.min(100, Math.round(100 * memory.usedBytes / memory.totalBytes)) : null;
  if (system.error || (ram === null && cpu === null) || (!pinned && Math.max(cpu ?? 0, ram ?? 0) < 90)) return null;
  const label = [cpu === null ? null : "Host CPU " + cpu + "%", ram === null ? null : "RAM " + ram + "%"].filter(Boolean).join(" · ");
  return (
    <Link to="/system" aria-label={label} title={label} className="workspace-control relative grid size-11 shrink-0 place-items-center rounded-xl">
      <svg viewBox="0 0 42 42" className="absolute size-10 -rotate-90" aria-hidden="true">
        <Ring r={17} value={cpu} /><Ring r={13} value={ram} />
      </svg>
      <Gauge size={15} aria-hidden="true" />
    </Link>
  );
}

export function GaugePreference() {
  const [pinned, setPinned] = useKept(KEY, false, isBoolean);
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input type="checkbox" className="toggle toggle-sm toggle-primary" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
      <span>Always show the CPU and RAM gauge
        <span className="block text-xs text-base-content/70">Otherwise it appears at 90% usage. The outer ring shows host CPU and the inner ring shows RAM.</span>
      </span>
    </label>
  );
}
