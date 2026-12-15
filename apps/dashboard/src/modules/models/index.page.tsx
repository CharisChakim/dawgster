/**
 * Provider profiles — the endpoints agents run against — and, on a tab of their own, the coding CLIs and their accounts
 * that external agents answer with (0.8.1): both are where an agent's answers come from, and the sign-in they take.
 * Remade with Apple HIG: clean profile cards and endpoint probe testing. Which agent uses which
 * model is each agent's own page; here a profile only says which agents use it — and, collapsed above the list, the
 * install's model tiers and what each helper runs on (0.8.0).
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Cpu, ExternalLink, Gauge, Plus, SquareTerminal, Trash2 } from "lucide-react";
import { api } from "@/commons/lib/api";
import type { AgentSummary, ProviderProfileView } from "@nouride/wire";
import { Card, EmptyState, ErrorNote, PageHeader } from "@/commons/components/ui/ui";
import { useConfirm } from "@/commons/components/ui/confirm";
import { gatewayPage, nougateConsoleUrl } from "@/commons/lib/bundled-gateway";
import { useSaved } from "@/commons/hooks/use-saved";
import { Count, SegmentedTabs } from "@/commons/components/ui/SegmentedTabs";
import { StickyBar } from "@/commons/components/ui/StickyBar";
import { ModelTiersButton } from "./components/ModelTiers";
import { OpenNougate, ProfileBadge } from "./components/ProviderState";
import { ProviderForm } from "./components/ProviderForm";
import { ConnectionPaths } from "./components/ConnectionPaths";
import { CodingClis } from "./components/CodingClis";
import { ProviderQuota } from "./components/ProviderQuota";
import { ListLoading } from "@/commons/components/ui/Spinner";
import { PAGE_ASKS } from "@/commons/components/agents/page-asks";

/**
 * What an install with no model provider is told, where its agents answer through a coding CLI: that Nouride's own
 * work around them runs through the CLI as well, and the one thing nothing does, the answer while that CLI cannot.
 */
const ON_SUBSCRIPTION =
  "Your agents answer through their coding app, signed in with your own account. Memory, skills and helper tasks can also use that plan. With one subscription, nothing answers while the coding app is signed out or at its plan's limit.";

/**
 * `tab` and `cli`: where the address says the page is, the Coding CLIs and one of them open. `onWhere`: told as the
 * person moves, so the address follows and a reload comes back to the same tab and the same CLI.
 */
type Source = "providers" | "clis" | "quota";
type Where = { tab?: Exclude<Source, "providers">; cli?: string };

export default function ModelsPage({ tab, cli, account, onWhere }: { tab?: Where["tab"]; cli?: string | undefined; account?: string; onWhere?: (where: Where) => void } = {}) {
  const queryClient = useQueryClient();
  const providers = useQuery({ queryKey: ["providers"], queryFn: api.providers });
  const status = useQuery({ queryKey: ["status"], queryFn: api.status });
  const setup = useQuery({ queryKey: ["setup"], queryFn: api.setupState });
  const [adding, setAdding] = useState<"direct" | "gateway" | null>(null);
  const [localSource, setLocalSource] = useState<Source>(tab ?? "providers");
  const source = onWhere ? tab ?? "providers" : localSource;
  const setSource = (next: Source) => {
    if (onWhere) onWhere(next === "providers" ? {} : { tab: next });
    else setLocalSource(next);
  };

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["providers"] });
  const list = providers.data?.providers ?? [];
  const agents = status.data?.agents ?? [];
  const onSubscription = agents.some((agent) => agent.external !== undefined);
  // By wire format: the one thing that decides which models and features a profile can carry.
  const [wire, setWire] = useState<"all" | "openai" | "anthropic">("all");
  const shown = list.filter((profile) => wire === "all" || profile.kind === wire);
  const count = (kind: string) => list.filter((profile) => profile.kind === kind).length;

  return (
    <div className="space-y-6 *:animate-fade">
      <PageHeader
        // The Coding CLIs have their own ask, in their explanation: "to add a model" is the other tab's, and two on a screen say nothing of which asks what.
        {...(source === "providers" ? { ask: PAGE_ASKS.models } : {})}
        title={source === "quota" ? "Provider quota" : "Models"}
        description={source === "quota" ? "How much of your connected subscriptions is left and when each limit resets." : "Connect an account, choose how your agents work, or check your remaining quota."}
        actions={
          source !== "providers" ? undefined : (
            <div className="flex flex-wrap items-center gap-2">
              {/* Nougate's own page, where its accounts are signed in: opened from here, beside its two providers. */}
              {gatewayPage(setup.data) ? <OpenNougate /> : null}
              <ModelTiersButton />
              <button
                type="button"
                className="btn btn-primary btn-sm rounded-xl gap-2 shadow-xs active:scale-95 transition-all"
                onClick={() => setAdding("direct")}
              >
                <Plus size={16} /> Add Provider
              </button>
            </div>
          )
        }
      />

      {/* Which list, and for the providers which kind: both stay at the top of the window while the list scrolls. */}
      <StickyBar
        label="Which models"
        tools={
          source === "providers" && list.length > 0 ? (
            <SegmentedTabs
              tabs={[
                { value: "all" as const, label: "All", after: <Count n={list.length} /> },
                { value: "openai" as const, label: "OpenAI-compatible", after: <Count n={count("openai")} /> },
                { value: "anthropic" as const, label: "Anthropic", after: <Count n={count("anthropic")} /> },
              ]}
              value={wire}
              onChange={setWire}
            />
          ) : undefined
        }
      >
        <SegmentedTabs
          tabs={[
            { value: "providers" as const, label: "Model providers", icon: Cpu },
            { value: "clis" as const, label: "Coding CLIs", icon: SquareTerminal },
            { value: "quota" as const, label: "Quota", icon: Gauge },
          ]}
          value={source}
          onChange={setSource}
        />
      </StickyBar>

      {source === "quota" ? <ProviderQuota profiles={list} agents={agents} account={account} /> : null}
      {source === "clis" ? <CodingClis open={cli} onOpen={(open) => onWhere?.(open ? { tab: "clis", cli: open } : { tab: "clis" })} /> : null}

      {source === "providers" && !adding && (
        <ConnectionPaths bundled={gatewayPage(setup.data)} running={!!setup.data?.bundledGateway?.available} ready={list.some((p) => p.bundled === "ready" && p.hasCredential)}
          onApps={() => setSource("clis")} onGateway={() => setAdding("gateway")} onProvider={() => setAdding("direct")} />
      )}
      {source === "providers" && adding && (
        <ProviderForm key={adding} gateway={adding === "gateway"}
          onClose={() => setAdding(null)}
          onSaved={() => {
            setAdding(null);
            void refresh();
          }}
        />
      )}

      {source !== "providers" ? null : providers.isPending ? (
        <ListLoading />
      ) : list.length === 0 ? (
        <Card>
          {/* An install on a subscription alone has none by choice: what that means is said, not "yet". */}
          {onSubscription ? <EmptyState pose="ready" title="Running on your subscription" description={ON_SUBSCRIPTION} /> : <EmptyState pose="ready" title="No providers yet" />}
        </Card>
      ) : (
        <>
        {shown.length === 0 ? <EmptyState pose="searching" title="No provider of this kind" /> : null}
        {/* Keyed by the kind picked, to fade in anew. */}
        <div key={wire} className="space-y-4">
          {shown.map((profile) => (
            <ProfileCard
              key={profile.name}
              profile={profile}
              usedBy={(status.data?.agents ?? [])
                .filter((agent) => agent.provider === profile.name)}
              onChanged={refresh}
            />
          ))}
        </div>
        </>
      )}

    </div>
  );
}

function ProfileCard({
  profile,
  usedBy,
  onChanged,
}: {
  profile: ProviderProfileView;
  usedBy: AgentSummary[];
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const saved = useSaved();
  const remove = useMutation({
    mutationFn: () => api.deleteProvider(profile.name),
    onSuccess: (answer) => {
      saved(answer, `Provider ${profile.name} removed`);
      onChanged();
    },
  });

  const console_ = nougateConsoleUrl(profile.baseUrl);
  // The gateway this daemon hosts has no console to link to, but it does have a page here.
  const bundled = profile.bundled;
  const { ask, dialog } = useConfirm();

  return (
    <Card
      title={profile.name}
      description={profile.baseUrl}
      actions={
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {/*
            Only for a nougate reachable from wherever this page is open. The bundled gateway binds
            loopback and serves no console, so `nougateConsoleUrl` returns null for it rather than
            offering a link to the reader's own machine.
          */}
          {console_ && (
            <a
              href={console_}
              target="_blank"
              rel="noreferrer noopener"
              className="btn btn-ghost btn-xs rounded-lg font-medium gap-1 hover:bg-base-200"
            >
              Console <ExternalLink size={11} />
            </a>
          )}
          {bundled && (
            <Link to="/llm-gateway" className="btn btn-ghost btn-xs rounded-lg font-medium gap-1 hover:bg-base-200">
              Open Nougate
            </Link>
          )}
          <ProfileBadge profile={profile} />
          <button
            type="button"
            className="btn btn-ghost btn-xs rounded-lg font-medium hover:bg-base-200"
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? "Cancel" : "Edit"}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs rounded-lg text-error hover:bg-error/10"
            disabled={usedBy.length > 0}
            title={usedBy.length > 0 ? `Used by: ${usedBy.map((agent) => agent.displayName || agent.id).join(", ")}` : "Delete provider"}
            aria-label={`Delete provider ${profile.name}`}
            onClick={async () => {
              const yes = await ask({
                title: `Remove provider ${profile.name}?`,
                body: profile.hasCredential
                  ? "Its settings and its stored key are deleted. No agent uses it, so nothing stops answering."
                  : "Its settings are deleted. No agent uses it, so nothing stops answering.",
                confirmLabel: "Remove",
              });
              if (yes) remove.mutate();
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      }
    >
      {editing ? (
        <ProviderForm
          existing={profile}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onChanged();
          }}
          embedded
        />
      ) : (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_2fr] text-sm *:min-w-0">
          <div className="p-3 rounded-xl bg-base-200/40 border border-base-content/[0.05]">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-base-content/65 mb-1 font-mono">
              Kind
            </dt>
            <dd className="font-semibold text-base-content">{profile.kind === "openai" ? "OpenAI compatible" : "Anthropic"}</dd>
          </div>
          <div className="p-3 rounded-xl bg-base-200/40 border border-base-content/[0.05]">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-base-content/65 mb-1 font-mono">
              Key Saved As
            </dt>
            <dd className="font-mono text-xs text-base-content/85 font-medium [overflow-wrap:anywhere]">{profile.apiKeySecret}</dd>
          </div>
          <div className="p-3 rounded-xl bg-base-200/40 border border-base-content/[0.05]">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-base-content/65 mb-1 font-mono">
              Used By
            </dt>
            <dd className="font-medium">
              {usedBy.length > 0 ? (
                <span className="flex flex-wrap gap-x-3">
                  {usedBy.map((agent) => (
                    <Link key={agent.id} to={agent.external ? "/agents/$agentId/cli" : "/agents/$agentId/model"} params={{ agentId: agent.id }}
                      className="inline-flex min-h-9 items-center font-semibold text-secondary underline-offset-4 [overflow-wrap:anywhere] hover:underline">
                      {agent.displayName || agent.id}
                    </Link>
                  ))}
                </span>
              ) : (
                <span className="text-base-content/65">No agent</span>
              )}
            </dd>
          </div>
        </dl>
      )}
      <ErrorNote error={remove.error} />
      {dialog}
    </Card>
  );
}
