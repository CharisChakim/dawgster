import { ArrowUpRight, KeyRound, Network, Terminal } from "lucide-react";
import { Link } from "@tanstack/react-router";

export function ConnectionPaths({ bundled, running, ready, onApps, onGateway, onProvider }: {
  bundled: boolean; running: boolean; ready: boolean; onApps: () => void; onGateway: () => void; onProvider: () => void;
}) {
  const tile = "workspace-control flex min-w-0 flex-col items-start gap-2 rounded-2xl border border-base-content/10 bg-base-100 p-4 text-left hover:border-secondary/40";
  return (
    <section aria-label="Choose a connection" className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <button type="button" onClick={onApps} className={tile}>
          <Terminal className="text-secondary" size={21} aria-hidden="true" />
          <strong>Use a coding app</strong>
          <span className="text-sm leading-relaxed text-base-content/75">Sign in through the app on this server. Each active agent runs its own process.</span>
        </button>
        {bundled ? (
          <Link to="/llm-gateway" className={tile}>
            <Network size={21} className="text-secondary" aria-hidden="true" />
            <strong className="flex flex-wrap items-center gap-2">Shared Nougate <span className="badge badge-sm font-mono">{!running ? "Off" : ready ? "Ready" : "On"}</span></strong>
            <span className="text-sm leading-relaxed text-base-content/75">{!running ? "Turn on Nougate to share one connection across agents. Check that your plan allows it." : ready ? "Choose a connected model in the agent’s settings. Agents share one process on this server." : "Add an account to Nougate to make its models available to agents."}</span>
          </Link>
        ) : (
          <button type="button" onClick={onGateway} data-connect-gateway="" className={tile}>
            <Network size={21} className="text-secondary" aria-hidden="true" />
            <strong>Connect Nougate</strong>
            <span className="text-sm leading-relaxed text-base-content/75">Connect to your own Nougate server and share it across agents.</span>
          </button>
        )}
        <button type="button" onClick={onProvider} className={tile}>
          <KeyRound size={21} className="text-secondary" aria-hidden="true" />
          <strong>API or local model</strong>
          <span className="text-sm leading-relaxed text-base-content/75">Enter a provider key or a local server address. Your provider may bill each request.</span>
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-base-content/75">
        <p>Choose a connection for each agent in its model settings.</p>
        {bundled && <button type="button" data-connect-gateway="" onClick={onGateway} className="btn btn-ghost min-h-11 text-secondary">Use another Nougate server <ArrowUpRight size={14} /></button>}
      </div>
    </section>
  );
}
