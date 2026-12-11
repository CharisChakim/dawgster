import { Link } from "@tanstack/react-router";
import { ArrowUpCircle, BookOpenText, ChevronRight, Gauge, Settings } from "lucide-react";
import { badgeState, useUpdate } from "@/commons/hooks/use-update";
import { cn } from "@/commons/lib/utils";
import { DAILY, OCCASIONAL, SETTINGS, isCurrent, visible } from "./nav";
import { ProviderShortcuts } from "./ProviderShortcuts";

export function UpdatesLink({ iconOnly = false, onNavigate }: { iconOnly?: boolean; onNavigate?: (() => void) | undefined }) {
  const update = useUpdate();
  const state = badgeState(update.data);
  const pending = state === "available" || state === "ready" || state === "downloading" || state === "paused";
  const labels = {
    available: "Update available",
    ready: "Update ready",
    downloading: "Downloading update",
    paused: "Update paused",
  } as const;
  const label = pending ? labels[state] : "What's new";
  const Icon = pending ? ArrowUpCircle : BookOpenText;

  return (
    <Link to="/update" onClick={onNavigate} title={label} aria-label={iconOnly ? label : undefined} className={cn("workspace-control relative flex min-h-10 shrink-0 items-center gap-2 rounded-xl text-sm font-semibold", iconOnly ? "size-11 justify-center" : "px-3", pending && "bg-success/10 text-success")}>
      <Icon size={18} aria-hidden="true" />
      {!iconOnly && <span key={label} className="motion-safe:animate-fade">{pending ? label : "What's new"}</span>}
      {iconOnly && pending && <span className="absolute top-2 right-2 size-2 rounded-full bg-success" aria-hidden="true" />}
    </Link>
  );
}

export function MobileWorkspaceActions({ admin, expanded = false, onNavigate }: { admin: boolean; expanded?: boolean; onNavigate?: (() => void) | undefined }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-0.5", expanded ? "flex-wrap" : "ml-auto")}>
      {admin && (expanded ? (
        <Link to="/models" search={{ tab: "quota" }} onClick={onNavigate} className="workspace-control flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold">
          <Gauge size={19} aria-hidden="true" /> Provider quota
        </Link>
      ) : <ProviderShortcuts />)}
      <UpdatesLink iconOnly={!expanded} onNavigate={onNavigate} />
    </div>
  );
}

export function WorkspaceHeader({ pathname, where }: { pathname: string; where: { admin: boolean; onBox: boolean } }) {
  const item = [...DAILY, ...visible(OCCASIONAL, where), ...SETTINGS.flatMap((group) => visible(group.items, where))]
    .find((entry) => isCurrent(entry, pathname));
  const Icon = pathname === "/update" ? ArrowUpCircle : item?.icon ?? Settings;
  return (
    <header className="hidden h-13 shrink-0 items-center justify-between gap-4 px-4 lg:flex" aria-label="Workspace toolbar">
      <div className="flex min-w-0 items-center gap-2.5 text-sm">
        <span className="text-base-content/65">Workspace</span>
        <ChevronRight size={13} className="shrink-0 text-base-content/50" aria-hidden="true" />
        <Icon size={15} className="shrink-0 text-secondary" aria-hidden="true" />
        <span className="truncate font-bold">{pathname === "/update" ? "Updates" : item?.label ?? "Settings"}</span>
      </div>
      <UpdatesLink />
    </header>
  );
}
