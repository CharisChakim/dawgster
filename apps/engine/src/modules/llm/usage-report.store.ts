import type { SqliteDb } from "@nouride/runtime";
import type { UsageReport, UsageTotals } from "@nouride/wire";
import { atLocal, localTime, safeTimeZone } from "@/commons/clock.ts";

type DailyModel = UsageTotals & { day: string; agentId: string; provider: string; model: string };

function empty(): UsageTotals {
  return {
    requests: 0, inputTokens: 0, outputTokens: 0, cachedInputTokens: null,
    estimatedRequests: 0, subscriptionRequests: 0, unpricedRequests: 0, estimatedCostUsd: null,
  };
}

function add(total: UsageTotals, row: UsageTotals): void {
  total.requests += row.requests;
  total.inputTokens += row.inputTokens;
  total.outputTokens += row.outputTokens;
  if (row.cachedInputTokens !== null) total.cachedInputTokens = (total.cachedInputTokens ?? 0) + row.cachedInputTokens;
  total.estimatedRequests += row.estimatedRequests;
  total.subscriptionRequests += row.subscriptionRequests;
  total.unpricedRequests += row.unpricedRequests;
  if (row.estimatedCostUsd !== null) total.estimatedCostUsd = (total.estimatedCostUsd ?? 0) + row.estimatedCostUsd;
}

function daysEndingAt(now: number, count: number, timezone: string) {
  const today = new Date(`${localTime(now, timezone).day}T00:00:00Z`);
  const dates = Array.from({ length: count }, (_, index) => {
    const calendarDay = new Date(today);
    calendarDay.setUTCDate(today.getUTCDate() + index + 1 - count);
    const day = calendarDay.toISOString().slice(0, 10);
    return { day, from: atLocal(day, "00:00", timezone) };
  });
  return dates.map((date, index) => ({ ...date, until: dates[index + 1]?.from ?? now + 1 }));
}

/** Read the usage ledger without using the cap's totals, which intentionally exclude CLI calls. */
export function usageReport(db: SqliteDb, now: number, count: 7 | 30, zone: string, agentId?: string): UsageReport {
  const timezone = safeTimeZone(zone);
  const days = daysEndingAt(now, count, timezone);
  const rows = db.prepare<DailyModel>(
    `WITH days AS (
       SELECT json_extract(value, '$.day') AS day, json_extract(value, '$.from') AS start_at,
              json_extract(value, '$.until') AS end_at FROM json_each(?)
     )
     SELECT days.day, u.agent_id AS agentId, u.provider, u.model,
            COUNT(*) AS requests, SUM(u.input_tokens) AS inputTokens, SUM(u.output_tokens) AS outputTokens,
            SUM(u.cached_input_tokens) AS cachedInputTokens,
            SUM(CASE WHEN u.estimated = 1 THEN 1 ELSE 0 END) AS estimatedRequests,
            SUM(CASE WHEN u.basis IN ('cli', 'included') THEN 1 ELSE 0 END) AS subscriptionRequests,
            SUM(CASE WHEN u.estimated_cost_usd IS NULL AND u.basis IS NOT 'cli' AND u.basis IS NOT 'included' THEN 1 ELSE 0 END) AS unpricedRequests,
            SUM(CASE WHEN u.basis IS NOT 'cli' AND u.basis IS NOT 'included' THEN u.estimated_cost_usd END) AS estimatedCostUsd
       FROM days JOIN llm_usage u ON u.timestamp >= days.start_at AND u.timestamp < days.end_at
       WHERE (? IS NULL OR u.agent_id = ?)
       GROUP BY days.day, u.agent_id, u.provider, u.model`,
  ).all(JSON.stringify(days), agentId ?? null, agentId ?? null);

  const totals = empty();
  const daily = new Map(days.map(({ day }) => [day, { day, ...empty() }]));
  const agents = new Map<string, UsageReport["agents"][number]>();
  const models = new Map<string, UsageReport["models"][number]>();
  for (const row of rows) {
    const { agentId, day, provider, model } = row;
    const modelKey = JSON.stringify([provider, model]);
    const agentTotal = agents.get(agentId) ?? { agentId, ...empty() };
    const modelTotal = models.get(modelKey) ?? { provider, model, ...empty() };
    add(totals, row);
    add(daily.get(day)!, row);
    add(agentTotal, row);
    add(modelTotal, row);
    agents.set(agentId, agentTotal);
    models.set(modelKey, modelTotal);
  }
  const byVolume = (a: UsageTotals, b: UsageTotals) => (b.inputTokens + b.outputTokens) - (a.inputTokens + a.outputTokens);
  return { timezone, totals, daily: [...daily.values()], agents: [...agents.values()].sort(byVolume), models: [...models.values()].sort(byVolume) };
}
