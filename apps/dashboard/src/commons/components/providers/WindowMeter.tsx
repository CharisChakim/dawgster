import { Clock3 } from "lucide-react";
import { ago, inTime } from "@/commons/lib/format";
import { remainingWords, type useProviderQuotaSummary } from "@/commons/hooks/use-provider-quota";
import { cn } from "@/commons/lib/utils";

type Account = ReturnType<typeof useProviderQuotaSummary>["accounts"][number];

export const RESET_TIME = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

export function WindowMeter({ window, now }: { window: Account["windows"][number]; now: number }) {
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
