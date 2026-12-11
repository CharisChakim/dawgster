export interface UsageTotals {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number | null;
  estimatedRequests: number;
  subscriptionRequests: number;
  unpricedRequests: number;
  estimatedCostUsd: number | null;
}

export interface UsageReport {
  timezone: string;
  totals: UsageTotals;
  daily: (UsageTotals & { day: string })[];
  agents: (UsageTotals & { agentId: string })[];
  models: (UsageTotals & { provider: string; model: string })[];
}
