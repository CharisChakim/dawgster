import { expect, test } from "bun:test";
import type { UsageReport } from "@nouride/wire";
import { answer, renderPage, useMountHarness, WIRE } from "./mount-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();

const usage = { requests: 3, inputTokens: 8000, outputTokens: 600, cachedInputTokens: null, estimatedRequests: 1, subscriptionRequests: 1, unpricedRequests: 1, estimatedCostUsd: 0.18 };
const REPORT: UsageReport = {
  timezone: "Asia/Jakarta",
  totals: usage,
  daily: [{ day: "2026-12-11", ...usage }],
  agents: [{ agentId: "nouva", ...usage }],
  models: [{ provider: "codex", model: "test-model", ...usage }],
};

test("admin can read usage and switch to the model breakdown; provider quota stays directly accessible", async () => {
  answer({ "/usage/report?days=30&agent=nouva": { status: 200, body: REPORT } });
  await renderPage("/usage?days=30&agent=nouva", async (host) => {
    await eventually(() => host.textContent?.includes("Recorded tokens") === true, 3_000, "usage report");
    expect(host.querySelector<HTMLSelectElement>('main select')?.value).toBe("30");
    expect(host.querySelector('main a[href$="/models?tab=quota"]')).not.toBeNull();
    expect(host.textContent).toContain("Price unavailable for 1 call.");
    expect(host.textContent).toContain("Asia/Jakarta");
    const tabs = [...host.querySelectorAll<HTMLButtonElement>('[aria-label="Breakdown by"] button')];
    tabs.find((tab) => tab.textContent === "Models")!.click();
    await eventually(() => host.querySelector("table")?.textContent?.includes("test-model") === true, 2_000, "models breakdown");
  });
});

test("usage distinguishes a failed load and a viewer without access", async () => {
  answer({ "/usage/report?days=7": { status: 500, body: { error: "Usage temporarily unavailable" } } });
  await renderPage("/usage", async (host) => {
    await eventually(() => host.querySelector("main [role=alert]") !== null, 3_000, "usage error");
    expect(host.textContent).not.toContain("No recorded usage");
  });
  const me = WIRE["/auth/me"] as { user: Record<string, unknown> };
  answer({ "/auth/me": { status: 200, body: { ...me, role: "viewer", user: { ...me.user, role: "viewer" } } } });
  await renderPage("/usage", async (host) => {
    await eventually(() => host.textContent?.includes("Only an administrator") === true, 3_000, "access state");
    expect(host.querySelector('nav[aria-label="Menu"] a[href$="/usage"]')).toBeNull();
  });
});
