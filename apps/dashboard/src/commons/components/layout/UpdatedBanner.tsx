/**
 * Two ways an open tab learns of a newer dashboard. Its service worker can stage a fresh shell
 * while someone is typing, or the running server can report a version different from the tab's.
 * Either way, the person chooses when to reload.
 */

import { useSyncExternalStore } from "react";
import { ArrowUpCircle, RotateCw } from "lucide-react";
import { reloadPage } from "@/commons/lib/reload";
import { newBuildWaiting, onNewBuildWaiting } from "@/commons/lib/shell-worker";

function DashboardUpdateNotice({ detail }: { detail: string }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-primary/20 bg-primary/8 px-3 py-2.5 sm:px-4 motion-safe:animate-workspace-enter">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/15">
        <ArrowUpCircle size={17} aria-hidden="true" />
      </span>
      <div role="status" className="min-w-40 flex-1">
        <p className="text-sm font-semibold">Dashboard update ready</p>
        <p className="text-xs leading-relaxed text-base-content/70">{detail}</p>
      </div>
      <button type="button" className="workspace-control btn btn-primary btn-sm ml-auto gap-1.5 max-sm:min-h-11" onClick={reloadPage}>
        <RotateCw size={14} aria-hidden="true" /> Reload dashboard
      </button>
    </div>
  );
}

export function UpdatedBanner({ running }: { running: string }) {
  return <DashboardUpdateNotice detail={`Dawgster is running ${running}. Reload to see the new dashboard.`} />;
}

/** Whether the shell's worker is waiting on a reload: the bar below is then the page's word on the update. */
export function useNewBuildWaiting(): boolean {
  return useSyncExternalStore(onNewBuildWaiting, newBuildWaiting, () => false);
}

export function NewBuildBar() {
  return <DashboardUpdateNotice detail="Finish any unsaved edits, then reload to see what changed." />;
}
