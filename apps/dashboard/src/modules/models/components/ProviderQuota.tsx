import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { ArrowUpRight, Cable, Clock3, Gauge, RefreshCw } from "lucide-react";
import type { AgentSummary, ProviderProfileView } from "@nouride/wire";
import { remainingWords, useProviderQuotaSummary } from "@/commons/hooks/use-provider-quota";
import { ago, inTime } from "@/commons/lib/format";
import { cn } from "@/commons/lib/utils";
import { ErrorNote } from "@/commons/components/ui/ui";
import { ListLoading } from "@/commons/components/ui/Spinner";
import { ProviderMark } from "@/commons/components/providers/ProviderMark";

type Quota = ReturnType<typeof useProviderQuotaSummary>;
type Account = Quota["accounts"][number];

const RESET_TIME = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

function WindowMeter({ window, now }: { window: Account["windows"][number]; now: number }) {
  const { label, remaining, resetsAt } = window;
  const elapsed = resetsAt !== null && resetsAt <= now;
  const low = remaining <= 10;
  const value = remainingWords(remaining);
  return (
    <li className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold text-base-content">{label}</span>
        {elapsed ? (
          <span className="shrink-0 text-xs font-medium text-base-content/65">Awaiting refresh</span>
        ) : (
          <span className={cn("shrink-0 font-mono text-sm font-semibold tabular-nums", low && "text-warning")}>{value} left</span>
        )}
      </div>
      {elapsed ? null : (
        <div
          role="progressbar"
          aria-label={`${label} remaining`}
          aria-valuenow={remaining}
          aria-valuetext={`${value} left`}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 overflow-hidden rounded-full bg-base-content/10"
        >
          <div
            aria-hidden="true"
            className={cn(
              "h-full origin-left rounded-full transition-transform duration-500 ease-out motion-reduce:transition-none",
              low ? "bg-warning" : "bg-primary",
            )}
            style={{ transform: `scaleX(${remaining / 100})` }}
          />
        </div>
      )}
      {resetsAt !== null ? (
        <p className="flex items-center gap-1.5 text-xs text-base-content/65">
          <Clock3 size={12} aria-hidden="true" />
          <time dateTime={new Date(resetsAt).toISOString()} title={RESET_TIME.format(resetsAt)}>
            {elapsed ? `Reset ${ago(resetsAt, now)}` : `Resets ${inTime(resetsAt, now)}`}
          </time>
        </p>
      ) : <p className="text-xs text-base-content/65">Reset time unavailable</p>}
    </li>
  );
}

function QuotaCard({ row, now, addressed }: { row: Account; now: number; addressed: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!addressed) return;
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [addressed]);
  return (
    <article
      ref={ref}
      id={row.anchor}
      tabIndex={-1}
      className={cn(
        "flex min-w-0 scroll-mt-32 flex-col gap-5 rounded-2xl border bg-base-100 p-4 shadow-xs sm:p-5",
        addressed ? "border-primary/45" : "border-base-content/10",
      )}
      aria-label={`${row.provider} · ${row.agent ?? row.account}`}
    >
      <header className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
          <ProviderMark mark={row.mark} size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-bold">{row.provider}</h3>
          <p className="break-words text-xs text-base-content/65">{row.agent ? `${row.agent}'s sign-in` : row.account}</p>
        </div>
        <Link
          to="/models"
          search={{ tab: "clis", cli: row.cli }}
          className="btn btn-ghost btn-square btn-sm shrink-0 rounded-lg touch-manipulation"
          aria-label={`Manage ${row.provider} account`}
          title={`Manage ${row.provider} account`}
        >
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>
      {row.state === "loading" ? <ListLoading count={1} /> : row.state === "error" ? (
        <p role="status" className="text-sm text-base-content/75">Couldn’t read this account’s quota. Try refreshing.</p>
      ) : row.windows.length > 0 ? (
        <>
          <ul className="space-y-4">
            {row.windows.map((window) => <WindowMeter key={window.key} window={window} now={now} />)}
          </ul>
          <div className="mt-auto space-y-1 border-t border-base-content/10 pt-3 text-xs text-base-content/65">
            {row.at !== null ? (
              <p>{row.said ? "Reported during a turn" : "Checked with the provider"} · <time dateTime={new Date(row.at).toISOString()} title={RESET_TIME.format(row.at)}>{ago(row.at, now)}</time></p>
            ) : null}
            {row.creditsLeft === false && !row.afterReset ? <p>No extra credits reported.</p> : null}
          </div>
        </>
      ) : <p className="text-sm text-base-content/65">{row.state === "unsupported" ? "Not reported" : "No quota reading for this sign-in yet."}</p>}
      {row.limits.map((limit) => <p key={limit} className="break-words text-xs text-warning">{limit.replaceAll("`", "")}</p>)}
    </article>
  );
}

export function ProviderQuota({ profiles, agents, account }: { profiles: readonly ProviderProfileView[]; agents: readonly AgentSummary[]; account: string | undefined }) {
  const quota = useProviderQuotaSummary();
  const usedProfiles = new Set(agents.filter((agent) => agent.enabled && !agent.external)
    .flatMap((agent) => [agent.provider, ...(agent.fallbacks ?? []).map(({ provider }) => provider)]));
  const inUse = profiles.filter((profile) => usedProfiles.has(profile.name));
  return (
    <div className="space-y-7">
      <section aria-labelledby="connected-subscriptions-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="connected-subscriptions-heading" className="flex items-center gap-2 text-sm font-bold">
            <Gauge size={17} className="shrink-0 text-primary" aria-hidden="true" /> Connected subscriptions
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm shrink-0 gap-2 rounded-lg touch-manipulation"
            onClick={() => void quota.refresh()}
            disabled={quota.isFetching}
          >
            <RefreshCw size={15} className={quota.isFetching ? "motion-safe:animate-spin" : undefined} aria-hidden="true" />
            {quota.isFetching ? "Checking…" : "Refresh"}
          </button>
        </div>
        {quota.listError ? <ErrorNote error={quota.listError} /> : quota.isPending ? <ListLoading shape="cards" count={2} /> : quota.accounts.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-base-content/15 bg-base-100/60 p-5 sm:p-6">
            <div className="min-w-0">
              <p className="text-sm font-bold">No subscriptions connected</p>
              <p className="mt-1 text-sm text-base-content/65">Sign in to a coding CLI to see the quota it reports.</p>
            </div>
            <Link to="/models" search={{ tab: "clis" }} className="btn btn-primary btn-sm gap-1.5 rounded-lg touch-manipulation">
              Open Coding CLIs <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {quota.accounts.map((row) => <QuotaCard key={row.key} row={row} now={quota.now} addressed={account === row.anchor} />)}
          </div>
        )}
      </section>
      {inUse.length > 0 ? (
        <section aria-labelledby="api-profiles-heading" className="space-y-3">
          <div>
            <h2 id="api-profiles-heading" className="flex items-center gap-2 text-sm font-bold">
              <Cable size={17} className="shrink-0 text-base-content/75" aria-hidden="true" /> API profiles in use
            </h2>
            <p className="mt-1 text-xs text-base-content/65">These profiles don’t provide subscription quota readings here.</p>
          </div>
          <ul className="divide-y divide-base-content/10 rounded-2xl border border-base-content/10 bg-base-100">
            {inUse.map((profile) => (
              <li key={profile.name} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3">
                <span className="min-w-0 break-words text-sm font-semibold">{profile.name}</span>
                <span className="text-xs text-base-content/65">Not reported</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
