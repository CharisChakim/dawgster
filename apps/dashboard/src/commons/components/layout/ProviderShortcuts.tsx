import { Link } from "@tanstack/react-router";
import { QuotaPreview } from "./QuotaPreview";
import { Gauge } from "lucide-react";
import { remainingWords, useProviderQuotaSummary } from "@/commons/hooks/use-provider-quota";
import { ProviderMark } from "@/commons/components/providers/ProviderMark";
import { ServerGauge } from "./ServerGauge";
import { useMe, isAdmin } from "@/commons/lib/session";
import { cn } from "@/commons/lib/utils";

type Account = ReturnType<typeof useProviderQuotaSummary>["accounts"][number];
type Period = Account["windows"][number];

function DialArc({ radius, percent }: { radius: number; percent: number }) {
  return (
    <g className={percent <= 15 ? "text-warning" : "text-[var(--quota-ring)]"}>
      <circle cx="18" cy="18" r={radius} strokeWidth="2" className="stroke-base-content/18" />
      {percent > 0 && (
        <circle cx="18" cy="18" r={radius} pathLength="100" strokeWidth="2" stroke="currentColor" strokeLinecap="round" strokeDasharray={100} strokeDashoffset={100 - percent} className="transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none" />
      )}
    </g>
  );
}

function standardPeriods(account: Account, now: number): [Period, Period] | undefined {
  const active = account.windows.filter((window) => !window.modelSpecific && (window.resetsAt === null || window.resetsAt > now));
  const short = active.find(({ minutes }) => minutes === 300);
  const weekly = active.find(({ minutes }) => minutes === 10_080);
  return short && weekly ? [short, weekly] : undefined;
}

const TILE = "workspace-control grid size-11 shrink-0 place-items-center rounded-xl";

function QuotaAccount({ account, now, busy, refresh }: { account: Account; now: number; busy: boolean; refresh: () => Promise<void> }) {
  const periods = account.state === "ready" ? standardPeriods(account, now) : undefined;
  const readings = periods
    ? periods.map(({ remaining, shortLabel }) => ({ remaining, label: shortLabel }))
    : account.remaining !== null ? [{ remaining: account.remaining, label: account.window }] : [];
  const reading = readings.map(({ remaining, label }) => `${remainingWords(remaining)} left${label ? ` · ${label}` : ""}`).join(", ");
  const label = `${account.provider} · ${account.agent ?? account.account} · ${reading || "Couldn’t read quota"}`;
  return (
    <QuotaPreview account={account} label={label} now={now} busy={busy} refresh={refresh}>
      <span className="relative grid size-9 place-items-center text-base-content/75" aria-hidden="true">
        <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 36 36" fill="none">
          {account.state === "error" ? (
            <circle cx="18" cy="18" r="16" strokeWidth="1.8" stroke="currentColor" strokeDasharray="2 2.5" />
          ) : readings.map(({ remaining }, index) => (
            <DialArc key={index} radius={16 - index * 3.5} percent={remaining} />
          ))}
        </svg>
        <ProviderMark mark={account.mark} size={15} />
      </span>
    </QuotaPreview>
  );
}

export function ProviderShortcuts({ vertical = false }: { vertical?: boolean }) {
  // The shell may be painting a cached session. Wait for this session before asking for admin data.
  const me = useMe();
  if (!isAdmin(me.data ?? null)) return null;
  return <AccountDials vertical={vertical} />;
}

function AccountDials({ vertical }: { vertical: boolean }) {
  const { accounts, now, isFetching, refresh } = useProviderQuotaSummary();
  const dials = accounts.filter(({ state }) => state === "ready" || state === "error");
  return (
    <section
      aria-label="Provider quota"
      className={cn("flex min-w-0 gap-0.5 overscroll-contain [scrollbar-width:thin]", vertical
        ? "max-h-[min(32dvh,13rem)] w-full flex-col items-center overflow-y-auto px-1"
        : "overflow-x-auto")}
    >
      <ServerGauge />
      {dials.length > 0 ? dials.map((account) => <QuotaAccount key={account.key} account={account} now={now} busy={isFetching} refresh={refresh} />) : (
        <Link to="/models" search={{ tab: "quota" }} title="Provider quota" aria-label="Provider quota" className={vertical ? TILE : "workspace-control flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-medium"}>
          <Gauge size={18} aria-hidden="true" />{!vertical && <span className="max-lg:hidden">Provider quota</span>}
        </Link>
      )}
    </section>
  );
}
