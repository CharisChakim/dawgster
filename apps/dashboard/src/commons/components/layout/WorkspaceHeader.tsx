import type { Ref } from "react";
import { useWorkspaceTools } from "./WorkspaceTools";
import { Link } from "@tanstack/react-router";
import { ArrowUpCircle, BookOpenText, ChevronRight, Cpu, Gauge, Settings } from "lucide-react";
import { badgeState, useUpdate } from "@/commons/hooks/use-update";
import { cn } from "@/commons/lib/utils";
import { DAILY, OCCASIONAL, SETTINGS, isCurrent, visible } from "./nav";
import { ProviderShortcuts } from "./ProviderShortcuts";

export function UpdatesLink({ iconOnly = false, onNavigate }: { iconOnly?: boolean; onNavigate?: (() => void) | undefined }) {
  const tools = useWorkspaceTools();
  const update = useUpdate();
  const state = badgeState(update.data);
  const pending = state === "available" || state === "ready" || state === "downloading" || state === "paused";
  const labels = {
    available: "Update available",
    ready: "Update ready",
    downloading: "Downloading update",
    paused: "Update paused",
  } as const;
  const transfer = update.data?.download;
  const percent = (state === "downloading" || state === "paused") && transfer?.total && transfer.total > 0
    ? Math.min(100, Math.max(0, Math.floor(100 * transfer.received / transfer.total))) : null;
  const label = pending ? labels[state] + (percent === null ? "" : " · " + percent + "%") : "What's new";
  const Icon = pending ? ArrowUpCircle : BookOpenText;

  return (
    <Link to="/update" onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        onNavigate?.();
        if (!pending && tools) {
          event.preventDefault();
          tools.open("notes");
        }
      }} title={label} aria-label={iconOnly ? label : undefined} className={cn("workspace-control relative flex min-h-10 shrink-0 items-center gap-2 rounded-xl text-sm font-semibold", iconOnly ? "size-11 justify-center" : "px-3", pending && "bg-success/10 text-success")}>
      <Icon size={18} aria-hidden="true" />
      {iconOnly && percent !== null && (
        <svg aria-hidden="true" viewBox="0 0 40 40" className="absolute size-10 -rotate-90" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="20" cy="20" r="17" opacity=".2" />
          <circle cx="20" cy="20" r="17" pathLength="100" strokeDasharray={percent + " 100"} />
        </svg>
      )}
      {!pending && tools?.unread && <span aria-label="Unread changes" className={cn("size-2 shrink-0 rounded-full bg-secondary", iconOnly && "absolute top-2 right-2")} />}
      {!iconOnly && <span key={label} className="motion-safe:animate-fade">{pending ? label : "What's new"}</span>}
      {iconOnly && pending && percent === null && <span className="absolute top-2 right-2 size-2 rounded-full bg-success" aria-hidden="true" />}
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

export function WorkspaceHeader({ pathname, where, launcher }: { launcher?: Ref<HTMLDivElement>; pathname: string; where: { admin: boolean; onBox: boolean } }) {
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
      <div className="flex shrink-0 items-center gap-2">
        {where.admin && pathname !== "/models" && (
          <Link to="/models" className="workspace-control inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold">
            <Cpu size={17} aria-hidden="true" /> Models
          </Link>
        )}
        <UpdatesLink />
        <div ref={launcher} className="shrink-0 empty:hidden" />
      </div>
    </header>
  );
}
