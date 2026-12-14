import { useShownMutation } from "@/commons/hooks/use-shown-mutation";
import { useState } from "react";
import { api } from "@/commons/lib/api";
import type { ProviderProfileView } from "@nouride/wire";
import { useSaved } from "@/commons/hooks/use-saved";
import { useProviderDraft } from "@/commons/hooks/use-provider-draft";
import { ExtraHeaders } from "@/commons/components/providers/ExtraHeaders";
import { KeyHints } from "@/commons/components/providers/KeyHints";
import { Check } from "lucide-react";
import { Card, ErrorNote, Field } from "@/commons/components/ui/ui";

const KINDS = [
  { id: "anthropic", label: "Anthropic", baseUrl: "https://api.anthropic.com/v1" },
  { id: "openai", label: "OpenAI-compatible", baseUrl: "https://api.openai.com/v1" },
];

function useSaveProfile(draft: ReturnType<typeof useProviderDraft>, apiKey: string, onSaved: () => void) {
  const { kind, name, baseUrl } = draft;
  const saved = useSaved();
  return useShownMutation({
    mutationFn: () =>
      api.saveProviderProfile({
        name,
        kind,
        baseUrl,
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        headers: draft.sentHeaders(),
      }),
    onSuccess: (answer) => {
      saved(answer, `Provider ${name}`, "The next call through it uses these.");
      onSaved();
    },
  });
}

function gatewayRoute(value: string, kind: string) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
      && url.pathname.replace(/\/$/, "").endsWith("/" + kind + "/v1");
  } catch {
    return false;
  }
}

export function ProviderForm({
  gateway = false,
  existing,
  onClose,
  onSaved,
  embedded = false,
}: {
  gateway?: boolean;
  existing?: ProviderProfileView;
  onClose: () => void;
  onSaved: () => void;
  embedded?: boolean;
}) {
  const draft = useProviderDraft({ name: existing?.name ?? (gateway ? "team-gateway" : ""), kind: existing?.kind ?? "openai", baseUrl: existing?.baseUrl ?? (gateway ? "" : KINDS[1]?.baseUrl ?? ""), ...(existing ? { headers: existing.headers, saved: true } : {}) });
  const { kind, setKind, name, setName, baseUrl, setBaseUrl } = draft;
  const [apiKey, setApiKey] = useState("");

  const validRoute = !gateway || gatewayRoute(baseUrl, kind);
  const incomplete = gateway && (!validRoute || !apiKey.trim());
  const probe = useShownMutation({ mutationFn: () => api.probe({ kind, baseUrl, apiKey }) });
  const save = useSaveProfile(draft, apiKey, onSaved);

  const body = (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!incomplete) save.mutate();
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label="Name"
          hint="How agents refer to it."
        >
          <input
            className="input w-full rounded-xl text-sm"
            value={name}
            disabled={Boolean(existing)}
            placeholder="e.g. anthropic-main, openai-default"
            onChange={(e) => setName(e.target.value)}
            required
          />
        </Field>

        <Field label="Kind" hint="Choose the format the server accepts.">
          <select
            className="select w-full rounded-xl text-sm"
            value={kind}
            onChange={(e) => {
              const next = e.target.value as "openai" | "anthropic";
              setKind(next);
              const preset = KINDS.find((entry) => entry.id === next);
              if (gateway) {
                setApiKey("");
                setBaseUrl(baseUrl.replace(/\/(?:openai|anthropic)\/v1\/?$/, "/" + next + "/v1"));
                probe.reset();
              } else if (preset && !existing) {
                setApiKey("");
                setBaseUrl(preset.baseUrl);
                probe.reset();
              }
            }}
          >
            {KINDS.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {gateway && <p className="text-sm leading-relaxed">Use your own Nougate server. Check that your plan allows access through Nougate. Review billing and backup models before assigning an agent.</p>}
      <Field label="Base URL" hint={gateway ? "Include /" + kind + "/v1 at the end. Changing the address clears the key." : ""}>
        <input
          className="input w-full font-mono text-sm rounded-xl"
          data-endpoint=""
          value={baseUrl}
          onChange={(e) => { setApiKey(""); setBaseUrl(e.target.value); probe.reset(); }}
          placeholder={gateway ? "https://nougate.example/" + kind + "/v1" : "https://api.openai.com/v1"}
          required
        />
      </Field>

      <Field
        label={gateway ? "Nougate key" : "API Key"}
        hint={
          gateway ? "Use a key created in Nougate for Dawgster. Never enter a subscription login here." : existing
            ? "Leave it empty to keep the key saved."
            : "Kept safe on this server and never shown again."
        }
      >
        <input
          className="input w-full font-mono text-sm rounded-xl"
          type="password"
          autoComplete="off"
          placeholder={existing ? "•••••••••••• (unchanged)" : ""}
          value={apiKey}
          onChange={(e) => { setApiKey(e.target.value); probe.reset(); }}
          required={gateway}
        />
      </Field>

      {/* Where a key comes from and what it costs; a line's "Use it" points the form at that service (`useProviderDraft`). */}
      {!gateway && <KeyHints onUse={(hint) => {
        if (hint.baseUrl !== baseUrl) setApiKey("");
        probe.reset();
        draft.point({ kind: hint.kind, baseUrl: hint.baseUrl, name: hint.id, ...(hint.headers ? { headers: hint.headers } : {}) });
      }} />}
      {!gateway && <ExtraHeaders value={draft.headers} onChange={draft.setHeaders} saved={Boolean(existing)} />}

      {probe.data && (
        <div className={`alert ${probe.data.ok ? "alert-success bg-success/10 border-success/30 text-success" : "alert-error bg-error/10 border-error/30 text-error"} text-xs rounded-xl p-3`}>
          {probe.data.ok ? (
            <div className="flex items-center gap-2 font-medium">
              <Check size={16} />
              <span>Connected: it offers {probe.data.models.length} models.</span>
            </div>
          ) : (
            <span>{probe.data.plain ?? probe.data.error ?? "It did not answer."}</span>
          )}
        </div>
      )}
      <ErrorNote error={save.error} />

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="submit"
          className="btn btn-primary btn-sm rounded-xl shadow-xs active:scale-95 transition-all"
          disabled={incomplete || save.isPending}
        >
          {save.isPending ? <span className="loading loading-spinner loading-xs" /> : null}
          {existing ? "Save Changes" : "Add Profile"}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm rounded-xl"
          disabled={!validRoute || !apiKey.trim() || !baseUrl.trim() || probe.isPending}
          onClick={() => probe.mutate()}
        >
          {probe.isPending ? <span className="loading loading-spinner loading-xs" /> : null}
          Test Connection
        </button>
        <button type="button" className="btn btn-ghost btn-sm rounded-xl" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );

  if (embedded) return body;
  return (
    <Card title={gateway ? "Connect Nougate" : "Add a Provider"} className="border-primary/30 shadow-lg">
      {body}
    </Card>
  );
}
