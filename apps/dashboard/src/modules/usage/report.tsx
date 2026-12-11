import type { UsageReport, UsageTotals } from "@nouride/wire";
import { FOLD } from "@/commons/components/ui/fold-table";
import { SegmentedTabs } from "@/commons/components/ui/SegmentedTabs";
import { cn } from "@/commons/lib/utils";

const integer = new Intl.NumberFormat();
const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
const usd = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 4 });
const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

const tokens = (row: UsageTotals) => row.inputTokens + row.outputTokens;
const money = (value: number | null) => value === null ? "—" : usd.format(value);
const dayLabel = (day: string) => date.format(new Date(`${day}T00:00:00Z`));
const calls = (count: number) => `${integer.format(count)} ${count === 1 ? "call" : "calls"}`;
const PANEL = "rounded-2xl border border-base-content/10 bg-base-100 p-4 sm:p-5";

export type Metric = "tokens" | "cost";
export type Group = "agents" | "models" | "days";

function UsageTrend({ daily, timezone, metric, setMetric }: Pick<UsageReport, "daily" | "timezone"> & { metric: Metric; setMetric: (value: Metric) => void }) {
  const value = (row: UsageTotals) => metric === "tokens" ? tokens(row) : row.estimatedCostUsd;
  const format = (amount: number | null) => metric === "tokens" ? integer.format(amount ?? 0) : money(amount);
  const maximum = Math.max(0, ...daily.map((row) => value(row) ?? 0));
  return (
    <section className={PANEL} aria-labelledby="usage-trend">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="usage-trend" className="text-lg font-semibold">Daily usage</h2>
          <p className="text-xs text-base-content/65">{timezone}</p>
        </div>
        <SegmentedTabs label="Chart metric" tabs={[{ value: "tokens", label: "Tokens" }, { value: "cost", label: "Estimated cost" }]} value={metric} onChange={setMetric} />{/* plain-words-ok: tokens are the unit reported by the provider */}
      </div>
      {metric === "cost" && daily.every((row) => row.estimatedCostUsd === null) ? (
        <p className="py-8 text-sm text-base-content/65">No metered cost was recorded in this period.</p>
      ) : (
        <div className="mt-4" aria-hidden="true">
          <p className="text-xs tabular-nums text-base-content/65">{format(maximum)}</p>
          <div className="mt-1 flex h-36 items-end gap-1 border-y border-base-content/10 px-0.5 sm:h-44 sm:gap-2">
            {daily.map((row) => {
              const amount = value(row);
              return <div key={row.day} className="min-w-0 flex-1 rounded-t bg-secondary/75 hover:bg-secondary motion-safe:transition-[height]" style={{ height: amount && maximum ? `${100 * amount / maximum}%` : 0 }} title={`${dayLabel(row.day)} · ${format(amount)}`} />;
            })}
          </div>
          <div className="mt-2 flex justify-between text-xs tabular-nums text-base-content/65">
            <span>{dayLabel(daily[0]!.day)}</span>
            <span>{dayLabel(daily.at(-1)!.day)}</span>
          </div>
        </div>
      )}
    </section>
  );
}

function UsageCell({ label, value }: { label: string; value: string }) {
  return (
    <td className={cn("text-right", FOLD.cell)}>
      <span className={cn("text-base-content/65", FOLD.label)}>{label} </span>{value}
    </td>
  );
}

function UsageBreakdown({ report, agentName, group, setGroup }: { report: UsageReport; agentName: (id: string) => string; group: Group; setGroup: (value: Group) => void }) {
  const rows = group === "agents"
    ? report.agents.map((row) => ({ key: row.agentId, title: agentName(row.agentId), row }))
    : group === "models"
      ? report.models.map((row) => ({ key: JSON.stringify([row.provider, row.model]), title: row.model, caption: row.provider, row }))
      : [...report.daily].reverse().map((row) => ({ key: row.day, title: dayLabel(row.day), row }));
  return (
    <section className={PANEL} aria-labelledby="usage-breakdown">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="usage-breakdown" className="text-lg font-semibold">Breakdown</h2>
        <SegmentedTabs label="Breakdown by" tabs={[{ value: "agents", label: "Agents" }, { value: "models", label: "Models" }, { value: "days", label: "Days" }]} value={group} onChange={setGroup} />
      </div>
      <div className="overflow-x-auto">
        <table className={cn(FOLD.table, "table-sm text-sm")}>
          <thead className={FOLD.head}>
            <tr className="text-base-content/65">
              <th scope="col">{group === "agents" ? "Agent" : group === "models" ? "Model" : "Day"}</th>
              <th scope="col" className="text-right">Input</th>
              <th scope="col" className="text-right">Output</th>
              <th scope="col" className="text-right">Cached input</th>
              <th scope="col" className="text-right">Estimated cost</th>
            </tr>
          </thead>
          <tbody className={FOLD.body}>
            {rows.map(({ key, title, row, ...details }) => (
              <tr key={key} className={cn(FOLD.row, "tabular-nums max-sm:px-0")}>
                <th scope="row" className={cn(FOLD.whole, "font-semibold [overflow-wrap:anywhere]")}>{title}{"caption" in details ? <span className="block text-xs font-normal text-base-content/65">{details.caption}</span> : null}</th>
                <UsageCell label="Input" value={integer.format(row.inputTokens)} />
                <UsageCell label="Output" value={integer.format(row.outputTokens)} />
                <UsageCell label="Cached input" value={row.cachedInputTokens === null ? "—" : integer.format(row.cachedInputTokens)} />
                <UsageCell label="Estimated cost" value={money(row.estimatedCostUsd)} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Report({ report, agentName, metric, setMetric, group, setGroup }: {
  report: UsageReport;
  agentName: (id: string) => string;
  metric: Metric;
  setMetric: (value: Metric) => void;
  group: Group;
  setGroup: (value: Group) => void;
}) {
  const { totals } = report;
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Recorded tokens", value: compact.format(tokens(totals)), exact: integer.format(tokens(totals)) }, // plain-words-ok: tokens are the unit reported by the provider
          { label: "Model calls", value: compact.format(totals.requests), exact: integer.format(totals.requests) },
          { label: "Cached input", value: totals.cachedInputTokens === null ? "—" : compact.format(totals.cachedInputTokens), exact: totals.cachedInputTokens === null ? "Not reported" : integer.format(totals.cachedInputTokens) },
          { label: "Estimated API cost", value: money(totals.estimatedCostUsd), exact: totals.estimatedCostUsd === null ? "No metered cost recorded" : money(totals.estimatedCostUsd) },
        ].map(({ label, value, exact }) => (
          <div key={label} className={PANEL}>
            <dt className="text-xs font-semibold text-base-content/70 sm:text-sm">{label}</dt>
            <dd className="mt-2 text-xl font-bold tabular-nums sm:text-2xl" title={exact}><span aria-hidden="true">{value}</span><span className="sr-only">{exact}</span></dd>
          </div>
        ))}
      </dl>
      <div className="space-y-1 text-xs leading-relaxed text-base-content/70">
        {totals.subscriptionRequests > 0 ? <p>{`${calls(totals.subscriptionRequests)} used a subscription.`}{totals.estimatedCostUsd === null ? "" : " The cost shown covers metered API calls."}</p> : null}
        {totals.unpricedRequests > 0 ? <p>{`Price unavailable for ${calls(totals.unpricedRequests)}.`}{totals.estimatedCostUsd === null ? "" : " The cost shown is partial."}</p> : null}
        {totals.estimatedRequests > 0 ? <p>{`Token counts for ${calls(totals.estimatedRequests)} were estimated.`}</p> : null}{/* plain-words-ok: tokens are the unit used in this report */}
      </div>
      <UsageTrend daily={report.daily} timezone={report.timezone} metric={metric} setMetric={setMetric} />
      <UsageBreakdown report={report} agentName={agentName} group={group} setGroup={setGroup} />
    </>
  );
}
