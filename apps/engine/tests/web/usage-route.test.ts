import { afterEach, beforeEach, expect, test } from "bun:test";
import { Hono } from "hono";
import { openDatabase, type SqliteDb } from "@nouride/runtime";
import type { UsageReport } from "@nouride/wire";
import { AuditLog } from "@/commons/audit.store.ts";
import { migrate } from "@/db/index.ts";
import { DEFAULT_CONFIG } from "@/modules/config/defaults.ts";
import { UsageStore } from "@/modules/llm/usage.store.ts";
import { UserStore } from "@/modules/users/users.store.ts";
import { mountControlRoutes, type ControlDeps } from "@/modules/web/control/index.ts";

const TOKEN = "usage-control-token-for-tests";
let db: SqliteDb;
let app: Hono;
let usage: UsageStore;
let users: UserStore;
let now: number;

beforeEach(async () => {
  db = openDatabase(":memory:");
  await migrate(db);
  const config = structuredClone(DEFAULT_CONFIG);
  config.daemon.timezone = "America/New_York";
  now = Date.parse("2026-03-08T12:00:00Z");
  users = new UserStore({ db });
  usage = new UsageStore(db, () => now);
  app = new Hono();
  mountControlRoutes(app, {
    ctx: { db, config, gateways: new Map(), startedAt: now, status: "ready", agentCount: 0, providerErrors: new Map() },
    token: TOKEN,
    audit: new AuditLog(db),
    users,
    usage,
  } as unknown as ControlDeps);
});
afterEach(() => db.close());

const get = (query = "", headers: Record<string, string> = { "x-nouride-token": TOKEN }) =>
  app.request(`/api/control/usage/report${query}`, { headers }, { clientAddress: "127.0.0.1" });
const row = { agentId: "bima", model: "claude-sonnet-4-5", provider: "direct", inputTokens: 3000, outputTokens: 200 };

test("usage reports local dates across DST and keeps CLI tokens separate from cost", async () => {
  const present = now;
  now = Date.parse("2026-03-08T04:59:59.999Z");
  usage.record({ ...row, cachedInputTokens: 1000 });
  now += 1;
  usage.record({ ...row, agentId: "moka", provider: "claude-code", cli: true, inputTokens: 2000 });
  db.prepare("UPDATE llm_usage SET estimated_cost_usd = NULL WHERE basis = 'cli'").run();
  now += 1;
  usage.record({ ...row, model: "unlisted-model", estimated: true });
  now = present;

  const response = await get("?days=7");
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const report = await response.json() as UsageReport;
  expect(report.timezone).toBe("America/New_York");
  expect(report.daily).toHaveLength(7);
  expect(report.daily.at(-2)).toMatchObject({ day: "2026-03-07", requests: 1, cachedInputTokens: 1000 });
  expect(report.daily.at(-1)).toMatchObject({ day: "2026-03-08", requests: 2, estimatedCostUsd: null, cachedInputTokens: null });
  expect(report.totals).toMatchObject({ requests: 3, inputTokens: 8000, outputTokens: 600, estimatedRequests: 1, subscriptionRequests: 1, unpricedRequests: 1 });
  expect(report.totals.estimatedCostUsd).toBeGreaterThan(0);
  expect(report.models).toHaveLength(3);

  const only = await (await get("?days=30&agent=moka")).json() as UsageReport;
  expect(only.daily).toHaveLength(30);
  expect(only.agents.map((item) => item.agentId)).toEqual(["moka"]);
  expect(only.totals).toMatchObject({ requests: 1, inputTokens: 2000, estimatedCostUsd: null, subscriptionRequests: 1 });
});

test("usage validates the period and refuses unauthorized and non-admin sessions", async () => {
  expect((await get("?days=90")).status).toBe(400);
  expect((await get("", {})).status).toBe(401);
  const operator = await users.create({ username: "usage-operator", password: "usage-test-password", role: "operator", createdBy: "test" });
  const session = users.startSession(operator.id).token;
  expect((await get("", { cookie: `nouride_session=${session}` })).status).toBe(403);
  const empty = await (await get()).json() as UsageReport;
  expect(empty.totals).toMatchObject({ requests: 0, estimatedCostUsd: null, cachedInputTokens: null });
});
