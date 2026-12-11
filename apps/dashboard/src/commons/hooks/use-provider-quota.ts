import { queryOptions, useQueries, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { CliAccountUse, CliAccountsView, CliAccountView } from "@nouride/wire";
import { api } from "@/commons/lib/api";
import { stillChecking, useCliAccounts } from "./use-cli-accounts";

const USE_FRESH_MS = 5 * 60_000;
const QUOTA_CLOCK_MS = 30_000;

export function cliAccountUsageQuery(cli: string, account: string, fresh = false) {
  return queryOptions({
    queryKey: ["cli-account-use", cli, account],
    queryFn: () => api.cliAccountUse(cli, account, fresh),
    staleTime: fresh ? 0 : USE_FRESH_MS,
    retry: false,
  });
}

export function quotaWindowLength(minutes: number | null): string {
  if (minutes === null) return "";
  if (minutes === 10_080) return "weekly";
  if (minutes % 1_440 === 0) return `${minutes / 1_440} days`;
  if (minutes % 60 === 0) return `${minutes / 60} hours`;
  return `${minutes} minutes`;
}

type Reading = Pick<CliAccountUse, "use" | "at" | "said" | "readFailed">;
type State = "ready" | "loading" | "unreported" | "unsupported" | "error";

interface QuotaWindow {
  key: string;
  label: string;
  shortLabel: string;
  remaining: number;
  resetsAt: number | null;
  minutes: number | null;
  modelSpecific: boolean;
}

interface QuotaAccount {
  key: string;
  anchor: string;
  cli: string;
  provider: string;
  mark?: CliAccountsView["mark"];
  account: string;
  agent?: string;
  remaining: number | null;
  window: string | null;
  state: State;
  windows: QuotaWindow[];
  at: number | null;
  said?: boolean;
  creditsLeft?: boolean;
  limits: readonly string[];
  afterReset: boolean;
}

export function quotaRemaining(usedPercent: number): number {
  return Math.min(100, Math.max(0, 100 - usedPercent));
}

export function remainingWords(value: number): string {
  return value > 0 && value < 1 ? "<1%" : `${Math.floor(value)}%`;
}

function windowsOf(reading: Reading | undefined): QuotaWindow[] {
  return (reading?.use?.limits ?? []).flatMap((limit) =>
    limit.windows.flatMap((window, index) => {
      if (!Number.isFinite(window.usedPercent) || window.usedPercent < 0) return [];
      const duration = quotaWindowLength(window.minutes);
      const label = duration && (limit.windows.length > 1 || limit.models?.length)
        && !limit.label.toLowerCase().includes(duration) ? `${limit.label} · ${duration}` : limit.label;
      return [{
        key: `${limit.id}-${index}`,
        label,
        shortLabel: limit.models?.length ? label : duration || label,
        remaining: quotaRemaining(window.usedPercent),
        resetsAt: window.resetsAt,
        minutes: window.minutes,
        modelSpecific: Boolean(limit.models?.length),
      }];
    }),
  );
}

function summaryOf(
  cli: CliAccountsView,
  account: CliAccountView,
  agent: { id: string; name: string } | undefined,
  reading: Reading | undefined,
  query: { isPending: boolean; isError: boolean },
  now: number,
): QuotaAccount {
  const windows = windowsOf(reading);
  const failed = query.isError || reading?.readFailed === true;
  const active = windows.filter((window) => window.resetsAt === null || window.resetsAt > now);
  const lowest = active.reduce<QuotaWindow | undefined>(
    (min, window) => !min || window.remaining < min.remaining ? window : min, undefined,
  );
  const parts = agent ? [cli.id, account.name, agent.id] : [cli.id, account.name];
  return {
    key: JSON.stringify(parts),
    anchor: `quota-${parts.map((part) => `${part.length}-${part}`).join("-")}`,
    cli: cli.id,
    provider: cli.name,
    ...(cli.mark ? { mark: cli.mark } : {}),
    account: account.name,
    ...(agent ? { agent: agent.name } : {}),
    remaining: !failed && lowest ? lowest.remaining : null,
    window: !failed && lowest ? lowest.shortLabel : null,
    state: cli.reportsQuota === false ? "unsupported" : query.isPending ? "loading" : failed ? "error" : lowest ? "ready" : "unreported",
    windows,
    at: reading?.at ?? null,
    ...(reading?.said !== undefined ? { said: reading.said } : {}),
    ...(reading?.use?.creditsLeft !== undefined ? { creditsLeft: reading.use.creditsLeft } : {}),
    limits: agent ? [] : account.limits ?? [],
    afterReset: windows.length > 0 && active.length === 0,
  };
}

function connectedAccounts(clis: readonly CliAccountsView[] | undefined) {
  return (clis ?? []).flatMap((cli) => {
    if (!cli.installed) return [];
    return cli.accounts.flatMap((account) => {
      const own = account.agents.filter((agent) => agent.signedIn === true);
      return account.signedIn === true || own.length > 0 ? [{ cli, account, own }] : [];
    });
  });
}

/**
 * The Models tab and shell read the same account queries. An account signed in by the dashboard is one row
 * even when it has several agents. Self sign-ins stay separate and signed-out accounts have no quota to ask for.
 */
export function useProviderQuotaSummary({ enabled = true }: { enabled?: boolean } = {}) {
  const queryClient = useQueryClient();
  const accounts = useCliAccounts({ enabled, staleTime: 60_000 });
  const connected = connectedAccounts(enabled && !accounts.isError ? accounts.data?.clis : undefined);
  const [refreshing, setRefreshing] = useState(false);
  const reads = useQueries({
    queries: connected.map(({ cli, account }) => ({
      ...cliAccountUsageQuery(cli.id, account.name),
      enabled: cli.reportsQuota !== false,
      refetchInterval: USE_FRESH_MS,
    })),
  });
  const [now, setNow] = useState(Date.now);
  const watching = connected.length > 0;
  useEffect(() => {
    if (!watching) return;
    setNow(Date.now());
    const tick = window.setInterval(() => setNow(Date.now()), QUOTA_CLOCK_MS);
    return () => window.clearInterval(tick);
  }, [watching]);

  return {
    accounts: connected.flatMap(({ cli, account, own }, index) => {
      const read = reads[index]!;
      if (account.signedIn === true) {
        return [summaryOf(cli, account, undefined, read.data?.agents ? undefined : read.data, read, now)];
      }
      return own.map((agent) => summaryOf(cli, account, agent, read.data?.agents?.find(({ id }) => id === agent.id), read, now));
    }),
    isPending: enabled && (accounts.isPending || (!watching && stillChecking(accounts.data?.clis))),
    isFetching: enabled && (refreshing || accounts.isFetching || reads.some((read) => read.isFetching)),
    listError: accounts.error,
    now,
    refresh: async () => {
      setRefreshing(true);
      try {
        const latest = await accounts.refetch();
        if (latest.isError) return;
        await Promise.allSettled(connectedAccounts(latest.data?.clis)
          .filter(({ cli }) => cli.reportsQuota !== false)
          .map(({ cli, account }) => queryClient.fetchQuery(cliAccountUsageQuery(cli.id, account.name, true))));
      } finally {
        setRefreshing(false);
      }
    },
  };
}
