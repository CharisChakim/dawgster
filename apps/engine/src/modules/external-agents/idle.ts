import type { CliConnection } from "./connection.ts";

const IDLE_MS = 5 * 60_000;

/**
 * Keep one recent, resumable worker warm per coding app. After an agent switches to a model, its old
 * worker has no more prompts to serve. The caller still protects active turns and background commands.
 */
export function idleTimeouts(
  running: ReadonlyMap<string, CliConnection>,
  agentsOn: ((cli: string) => string[]) | undefined,
  pressure: boolean,
  override?: number,
): (agent: string, worker: CliConnection) => number {
  if (override !== undefined) return () => override;
  const warm = new Map<string, CliConnection>();
  const assigned = new Map<string, Set<string>>();
  for (const [agent, worker] of running) {
    if (worker.closed || !worker.info?.agentCapabilities?.loadSession) continue;
    const cli = worker.row.id;
    if (agentsOn && !assigned.has(cli)) assigned.set(cli, new Set(agentsOn(cli)));
    if (assigned.get(cli)?.has(agent) === false) continue;
    const prior = warm.get(cli);
    if (!prior || prior.lastUsed <= worker.lastUsed) warm.set(cli, worker);
  }
  return (agent, worker) => {
    if (!worker.info?.agentCapabilities?.loadSession) return IDLE_MS;
    const cli = worker.row.id;
    // Closing a previous worker can yield. Check a switch back before discarding this session.
    if (assigned.get(cli)?.has(agent) === false) return agentsOn?.(cli).includes(agent) ? IDLE_MS : 0;
    if (pressure) return 60_000;
    return warm.get(cli) === worker ? IDLE_MS : 120_000;
  };
}
