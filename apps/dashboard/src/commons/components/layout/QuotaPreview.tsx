import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, RefreshCw, X } from "lucide-react";
import { ProviderMark } from "@/commons/components/providers/ProviderMark";
import { WindowMeter } from "@/commons/components/providers/WindowMeter";
import type { useProviderQuotaSummary } from "@/commons/hooks/use-provider-quota";
import { ago } from "@/commons/lib/format";

type Account = ReturnType<typeof useProviderQuotaSummary>["accounts"][number];

export function QuotaPreview({ account, label, now, busy, refresh, children }: {
  account: Account;
  label: string;
  now: number;
  busy: boolean;
  refresh: () => Promise<void>;
  children: ReactNode;
}) {
  const id = useId();
  const viewingQuota = useRouterState({ select: (state) => state.location.pathname === "/models" && state.location.search.tab === "quota" });
  const trigger = useRef<HTMLAnchorElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"peek" | "open" | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const clear = () => window.clearTimeout(timer.current);
  const close = () => { clear(); setMode(null); };
  const dismiss = () => { close(); trigger.current?.focus(); };
  const leave = () => {
    clear();
    if (mode === "peek") timer.current = window.setTimeout(close, 180);
  };
  useEffect(() => clear, []);
  useLayoutEffect(() => {
    if (!mode || !card.current || !trigger.current) return;
    const panel = card.current;
    const link = trigger.current;
    function position() {
      const box = link.getBoundingClientRect();
      const width = Math.min(window.innerWidth, document.body.clientWidth || window.innerWidth);
      panel.style.maxWidth = Math.max(0, width - 24) + "px";
      const space = width - panel.offsetWidth - 12;
      const beside = box.right + 10 <= space;
      const left = width < 480 ? (width - panel.offsetWidth) / 2 : beside ? box.right + 10 : Math.min(space, box.left);
      panel.style.left = Math.max(12, left) + "px";
      const top = beside ? box.top - 20 : box.bottom + 8;
      panel.style.top = Math.max(12, Math.min(window.innerHeight - panel.offsetHeight - 12, top)) + "px";
    }
    function outside(event: Event) {
      if (event.target instanceof Node && !panel.contains(event.target) && !link.contains(event.target)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        if (mode === "open") dismiss();
        else close();
      }
    }
    position();
    if (mode === "open") panel.focus({ preventScroll: true });
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    document.addEventListener("keydown", escape, true);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [mode, account.windows.length, account.state]);
  return (
    <>
      <Link ref={trigger} to="/models" search={{ tab: "quota" }} hash={account.anchor}
        aria-label={label} aria-expanded={!!mode} aria-haspopup="dialog" aria-controls={mode ? id : undefined}
        className="workspace-control grid size-11 shrink-0 place-items-center rounded-xl aria-expanded:bg-base-content/10"
        onPointerEnter={(e) => {
          clear();
          if (e.pointerType === "mouse" && !mode) timer.current = window.setTimeout(() => setMode("peek"), 220);
        }}
        onPointerLeave={leave}
        onClick={(event) => {
          if (viewingQuota) { close(); return; }
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          clear();
          setMode(mode === "open" ? null : "open");
        }}>{children}</Link>
      {mode && createPortal(
        <div ref={card} id={id} data-quota-preview="" role="dialog" aria-label={account.provider + " quota"} tabIndex={-1}
          onPointerEnter={clear} onPointerLeave={leave}
          className="fixed z-[100] max-h-[calc(100dvh-1.5rem)] w-[min(21rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-2xl border border-base-content/10 bg-base-100 p-5 text-base-content shadow-xl outline-none">
          <div className="flex items-center gap-3">
            <ProviderMark mark={account.mark} size={23} />
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-bold">{account.provider}</h2>
              <p className="truncate text-xs text-base-content/70">{account.agent ?? account.account}</p>
            </div>
            <button type="button" className="btn btn-ghost btn-square size-10" aria-label="Refresh quota" disabled={busy} onClick={() => void refresh()}>
              <RefreshCw size={16} className={busy ? "motion-safe:animate-spin" : ""} />
            </button>
            <button type="button" className="btn btn-ghost btn-square size-10" aria-label="Close quota" onClick={dismiss}><X size={17} /></button>
          </div>
          {account.state === "error" ? <p className="mt-5 text-sm">Quota unavailable. Try refreshing or check the account.</p> :
            <ul className="mt-5 space-y-5 [overflow-wrap:anywhere]">
              {account.windows.map((period) => <WindowMeter key={period.key} window={period} now={now} />)}
            </ul>}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-base-content/10 pt-3 text-xs">
            <span className="text-base-content/65">{account.at ? "Updated " + ago(account.at, now) : ""}</span>
            <Link data-quota-open="" to="/models" search={{ tab: "quota" }} hash={account.anchor} onClick={close}
              className="flex min-h-10 items-center gap-1 font-semibold text-primary">View account <ArrowUpRight size={15} /></Link>
          </div>
        </div>, document.body)}
    </>
  );
}
