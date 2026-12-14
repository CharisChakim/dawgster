/** Local shortcuts. Read titles with the current account so a removed page never leaves cached content on Home. */
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FileText, Pin, PinOff } from "lucide-react";
import { useKept } from "@/commons/hooks/use-kept";
import { api } from "@/commons/lib/api";
import { useMe } from "@/commons/lib/session";
import { folderName, type ArtifactAt } from "./beside";

type Shortcut = ArtifactAt & { from?: string };
const empty: Shortcut[] = [];
const valid = (value: unknown): value is Shortcut[] => Array.isArray(value) && value.every((item) =>
  item && typeof item.agentId === "string" && typeof item.path === "string" && (item.from === undefined || typeof item.from === "string"),
);
const same = (a: ArtifactAt, b: ArtifactAt) => a.agentId === b.agentId && a.path === b.path;

function usePages() {
  const actor = useMe().data?.actor;
  const [pages, save] = useKept("dawgster-pages:" + actor, empty, valid);
  const remove = (at: ArtifactAt) => save((old) => old.filter((page) => !same(page, at)));
  return { actor, pages, save, remove };
}

export function PinPage({ at, from }: { at: ArtifactAt; from: string | undefined }) {
  const { actor, pages, save, remove } = usePages();
  if (!actor) return null;
  const pinned = pages.some((page) => same(page, at));
  const label = pinned ? "Unpin from Home" : "Pin to Home";
  const toggle = () => pinned ? remove(at) : save((old) => [{ agentId: at.agentId, path: at.path, ...(from ? { from } : {}) }, ...old.filter((page) => !same(page, at))]);
  return (
    <button type="button" className="btn btn-sm btn-square size-11 shrink-0 rounded-xl border-base-content/10 bg-base-100 sm:size-9"
      aria-label={label} title={label + " in this browser"} aria-pressed={pinned} onClick={toggle}>
      <Pin size={16} className={pinned ? "fill-secondary text-secondary" : ""} aria-hidden="true" />
    </button>
  );
}

function PageLink({ page, remove }: { page: Shortcut; remove: () => void }) {
  const { agentId, path, from } = page;
  const about = useQuery({ queryKey: ["artifact-about", agentId, path], queryFn: () => api.artifactAbout(agentId, path), retry: false, staleTime: 30_000 });
  const title = about.data?.title || folderName(path);
  return (
    <li className="flex min-w-0 items-center gap-1 rounded-2xl border border-base-content/10 bg-base-100 p-1">
      <Link to="/artifacts/$agentId/$" params={{ agentId, _splat: path }} search={from ? { from } : {}}
        className="workspace-control flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-1" title={title}>
        <FileText size={18} className="shrink-0 text-secondary" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{title}</span>
          <span className="block truncate text-xs text-base-content/70">{about.isError ? "Page unavailable" : agentId}</span>
        </span>
      </Link>
      <button className="btn btn-ghost btn-square size-11 shrink-0" type="button" title="Unpin from Home" aria-label={"Unpin " + title} onClick={remove}>
        <PinOff size={15} aria-hidden="true" />
      </button>
    </li>
  );
}

export function PinnedPages() {
  const { actor, pages, remove } = usePages();
  if (!actor || !pages.length) return null;
  return (
    <section data-pinned-pages="" aria-label="Pinned pages">
      <h2 className="mb-2 font-bold">Pinned pages</h2>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {pages.map((page) => <PageLink key={JSON.stringify([page.agentId, page.path])} page={page} remove={() => remove(page)} />)}
      </ul>
    </section>
  );
}
