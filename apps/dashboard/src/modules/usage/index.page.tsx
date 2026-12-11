import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Gauge, RefreshCw } from "lucide-react";
import { useState } from "react";
import type { UsageReport } from "@nouride/wire";
import { ListLoading } from "@/commons/components/ui/Spinner";
import { EmptyState, ErrorNote, PageHeader } from "@/commons/components/ui/ui";
import { api } from "@/commons/lib/api";
import { control, request } from "@/commons/lib/api.client";
import { isAdmin, useMe } from "@/commons/lib/session";
import { Report, type Group, type Metric } from "./report";

export default function UsagePage({ days, agent, onFilter }: {
  days: 7 | 30;
  agent: string | undefined;
  onFilter: (days: 7 | 30, agent?: string) => void;
}) {
  const me = useMe();
  const [metric, setMetric] = useState<Metric>("tokens");
  const [group, setGroup] = useState<Group>("agents");
  const admin = isAdmin(me.data ?? null);
  const status = useQuery({ queryKey: ["status"], queryFn: api.status, enabled: admin });
  const query = new URLSearchParams({ days: String(days), ...(agent ? { agent } : {}) });
  const usage = useQuery({
    queryKey: ["usage", me.data?.actor, days, agent],
    queryFn: () => request<UsageReport>(`${control}/usage/report?${query}`),
    enabled: admin,
    staleTime: 30_000,
    retry: false,
  });
  const names = new Map(status.data?.agents.map((one) => [one.id, one.displayName || one.id]));
  for (const one of usage.data?.agents ?? []) if (!names.has(one.agentId)) names.set(one.agentId, one.agentId);
  if (agent && !names.has(agent)) names.set(agent, agent);

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader title="Usage" description="Model calls, tokens (pieces of text a model reads or writes), and estimated API costs." /* plain-words-ok: tokens are the unit reported by the provider */ actions={admin ? (
        <Link to="/models" search={{ tab: "quota" }} className="btn btn-ghost btn-sm gap-2">
          <Gauge size={16} aria-hidden="true" /> Provider quota
        </Link>
      ) : undefined} />
      {me.isPending ? <ListLoading shape="cards" count={2} /> : !admin ? (
        <p className="text-sm text-base-content/70">Only an administrator can view server usage.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-xs font-semibold text-base-content/70">
              Period
              <select className="select select-sm w-auto rounded-xl" value={days} onChange={(event) => onFilter(event.target.value === "30" ? 30 : 7, agent)}>
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-base-content/70">
              Agent
              <select className="select select-sm w-full max-w-52 rounded-xl" value={agent ?? ""} onChange={(event) => onFilter(days, event.target.value || undefined)}>
                <option value="">All agents</option>
                {[...names].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <button type="button" className="btn btn-ghost btn-sm gap-2" disabled={usage.isFetching} onClick={() => void usage.refetch()}>
              <RefreshCw size={15} aria-hidden="true" /> Refresh
            </button>
          </div>
          <ErrorNote error={usage.error} />
          {usage.isPending ? <ListLoading shape="cards" count={3} /> : usage.data ? (
            usage.data.totals.requests > 0 ? <Report report={usage.data} agentName={(id) => names.get(id) ?? id} metric={metric} setMetric={setMetric} group={group} setGroup={setGroup} />
              : <EmptyState pose="searching" title="No recorded usage" description="There are no model calls in this period for the selected agents." />
          ) : null}
        </>
      )}
    </div>
  );
}
