/**
 * How much of a coding-CLI account's plan is used, as its maker or its CLI last said: each limit, the share that remains
 * and when it starts again. Asked on its own once the accounts are listed, so a maker slow to answer holds up nothing.
 * Where each agent on the account signs in by itself, each agent's own, under its name.
 */

import { useQuery } from "@tanstack/react-query";
import type { CliAccountUse } from "@nouride/wire";
import { cliAccountUsageQuery, quotaRemaining, quotaWindowLength, remainingWords } from "@/commons/hooks/use-provider-quota";
import { ago, inTime } from "@/commons/lib/format";

export function AccountUse({ cli, account, names, reportsQuota }: { cli: string; account: string; names: Readonly<Record<string, string>>; reportsQuota?: boolean | undefined }) {
  const query = useQuery({ ...cliAccountUsageQuery(cli, account), enabled: reportsQuota !== false });
  if (reportsQuota === false) return <p className="text-base-content/65 text-xs" data-account-use>Not reported</p>;
  if (query.isPending || query.isError) return null;
  if (!query.data.agents) return <UseLines seen={query.data} />;
  return (
    <div className="space-y-2" data-account-use-each>
      {query.data.agents.map((agent) => (
        <div key={agent.id} className="space-y-1">
          <p className="text-xs font-semibold">{names[agent.id] ?? agent.id}'s own sign-in</p>
          <UseLines seen={agent} />
        </div>
      ))}
    </div>
  );
}

function UseLines({ seen }: { seen: Pick<CliAccountUse, "use" | "at" | "said" | "readFailed"> }) {
  const { use, at, said } = seen;
  if (!use || use.limits.length === 0) {
    return (
      <p className="text-base-content/65 text-xs" data-account-use>
        {seen.readFailed ? "Couldn’t read this account’s quota." : "No quota reading for this sign-in yet."}
      </p>
    );
  }
  return (
    <ul className="space-y-1.5" data-account-use>
      {use.limits.flatMap((limit) =>
        limit.windows.flatMap((window, index) => {
          if (!Number.isFinite(window.usedPercent) || window.usedPercent < 0) return [];
          const remaining = quotaRemaining(window.usedPercent);
          const elapsed = window.resetsAt !== null && window.resetsAt <= Date.now();
          return [<li key={`${limit.id}-${index}`} className="text-xs">
            <span className="flex flex-wrap justify-between gap-x-2">
              <span>{limit.windows.length > 1 && window.minutes !== null ? `${limit.label}, ${quotaWindowLength(window.minutes)}` : limit.label}</span>
              <span className="text-base-content/65">
                {elapsed ? "Awaiting refresh" : `${remainingWords(remaining)} left${window.resetsAt ? `, resets ${inTime(window.resetsAt)}` : ""}`}
              </span>
            </span>
            {!elapsed && <progress className={`progress h-1.5 w-full ${remaining <= 10 ? "progress-warning" : "progress-primary"}`} value={remaining} max={100} />}
          </li>];
        }),
      )}
      {use.creditsLeft === false ? <li className="text-warning text-xs">No credits left beyond these limits.</li> : null}
      {at ? <li className="text-base-content/65 text-[11px]">{said ? `Said while an agent worked on it, ${ago(at)}.` : `Read ${ago(at)}.`}</li> : null}
    </ul>
  );
}
