import type { UsageReport } from "@nouride/wire";
import { atLeast } from "@/modules/users/auth.ts";
import type { ControlApp, ControlDeps } from "../types.ts";

export function registerUsageRoutes(control: ControlApp, deps: ControlDeps): void {
  control.get("/usage/report", (c) => {
    if (!atLeast(c.get("principal"), "admin")) return c.json({ error: "Only an administrator can view server usage." }, 403);
    if (!deps.usage) return c.json({ error: "This server does not record usage." }, 501);
    const days = c.req.query("days") ?? "7";
    if (days !== "7" && days !== "30") return c.json({ error: "Choose a 7 or 30 day period." }, 400);
    const agentId = c.req.query("agent");
    if (agentId !== undefined && (!agentId || agentId.length > 128)) return c.json({ error: "Invalid agent." }, 400);
    c.header("Cache-Control", "no-store");
    return c.json(deps.usage.report(days === "30" ? 30 : 7, deps.ctx.config.daemon.timezone, agentId) satisfies UsageReport);
  });
}
