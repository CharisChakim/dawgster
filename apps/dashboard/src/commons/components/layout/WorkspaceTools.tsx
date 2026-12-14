import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Bot, Dog, Files, Folder, Search, Settings, Target, Users, X } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useKept } from "@/commons/hooks/use-kept";
import { api } from "@/commons/lib/api";
import { cn } from "@/commons/lib/utils";
import { Mascot } from "../brand/Mascot";
import { Highlights, latest, previous } from "../releases/Highlights";
import { Leaving, overPage } from "../ui/OverPage";
import { DAILY, OCCASIONAL, SETTINGS, visible, type NavItem } from "./nav";

type View = "notes" | "find";
type Access = { admin: boolean; onBox: boolean };
const Tools = createContext<{ open: (view: View) => void; unread: boolean } | null>(null);
export const useWorkspaceTools = () => useContext(Tools);

export function FindButton({ compact = false }: { compact?: boolean }) {
  const tools = useWorkspaceTools();
  if (!tools) return null;
  return (
    <button type="button" data-find="" aria-label="Search tools and agents" title="Search tools and agents" aria-keyshortcuts="Control+k Meta+k"
      onClick={() => tools.open("find")}
      className={cn("workspace-control flex min-h-11 shrink-0 items-center gap-2 rounded-xl text-sm font-semibold text-base-content/80",
        compact ? "w-11 justify-center" : "mx-3 mt-3 border border-base-content/10 bg-base-100/70 px-3")}>
      <Search size={17} aria-hidden="true" />
      {!compact && <>Search <kbd className="ml-auto hidden text-xs font-medium text-base-content/65 lg:inline">{typeof navigator !== "undefined" && /Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K"}</kbd></>}
    </button>
  );
}

export function WorkspaceTools({ children, actor, where, onOpen, historyPage }: {
  children: ReactNode; actor: string; where: Access; onOpen: () => void; historyPage: boolean;
}) {
  const [seen, mark] = useKept("dawgster-notes:" + actor, "", (value): value is string => typeof value === "string");
  const [view, setView] = useState<View | null>(null);
  const [before] = useState(seen);

  useEffect(() => {
    if (historyPage || !seen) {
      // A first visit has a dot, never a dialog in the way of starting a chat.
      mark(historyPage ? latest : "first:" + latest);
    } else if (/^(first:)?\d{4}-\d{2}-\d{2}$/.test(seen) && seen.slice(-10) < latest) {
      setView("notes");
      mark(latest);
    }
  }, [historyPage, seen, mark]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.shiftKey || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "k") return;
      if (document.querySelector('dialog[open], .modal-open, [data-sheet][data-open]')) return;
      e.preventDefault();
      setView("find");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  function open(next: View) {
    onOpen();
    if (next === "notes") mark(latest);
    setView(next);
  }

  return (
    <Tools.Provider value={{ open, unread: seen !== latest }}>
      {children}
      <Leaving value={view}>{(shown) => <WorkspaceDialog view={shown} where={where} upgraded={before === previous || before === "first:" + previous} close={() => setView(null)} />}</Leaving>
    </Tools.Provider>
  );
}

function WorkspaceDialog({ view, upgraded, close, where }: { view: View; upgraded: boolean; close: () => void; where: Access }) {
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = modal.current!;
    node.showModal();
    node.querySelector<HTMLElement>("[data-initial]")?.focus({ preventScroll: true });
    return () => node.close();
  }, []);
  return overPage(
    <dialog ref={modal} aria-label={view === "notes" ? "What's new" : "Search tools and agents"}
      onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      className="m-auto w-[min(36rem,94vw)] max-w-none rounded-[24px] bg-base-100 p-0 text-base-content shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-xs motion-safe:animate-enter">
      <div className="flex max-h-[min(85dvh,44rem)] flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-base-content/10 px-4 py-3 sm:px-6">
          <Mascot pose="head" decorative className="w-11 shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold tracking-tight">{view === "notes" ? "What's new" : "Search Dawgster"}</h2>
            {view === "notes" && <p className="text-xs text-base-content/70">{upgraded && "0.8.63 → "}0.8.64 · December 14, 2026</p>}
          </div>
          <button type="button" className="btn btn-ghost btn-square size-11" aria-label="Close" onClick={close}><X size={18} /></button>
        </header>
        {view === "find" ? <Finder where={where} close={close} /> : (
          <>
            <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6" tabIndex={0}><Highlights /></div>
            <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-base-content/10 px-4 py-3 sm:px-6">
              <Link to="/update" onClick={close} className="workspace-control inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-secondary">
                Full changelog <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <button type="button" className="btn btn-primary min-h-11 px-6" data-initial="" onClick={close}>Done</button>
            </footer>
          </>
        )}
      </div>
    </dialog>,
  );
}

const aliases: Record<string, string> = {
  "/agents": "office dogs team look avatar", "/models": "provider quota limits", "/chat": "history new conversation",
  "/work": "approvals", "/jobs": "jobs", "/system": "cpu ram server", "/automations": "schedule calendar", "/update": "what's new changelog",
  "/secrets": "secrets passwords keys", "/usage": "cost spend",
};

// Destinations reached through section tabs, plus the landing page of Settings.
const shortcuts: NavItem[] = [
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/missions", label: "Missions", icon: Target },
  { to: "/jobs", label: "Helpers", icon: Bot },
  { to: "/people", label: "People", icon: Users },
  { to: "/groups", label: "Groups", icon: Users },
  { to: "/workspace", label: "Workspace", icon: Folder, adminOnly: true },
  { to: "/files", label: "Files", icon: Files, adminOnly: true },
];

function Finder({ where, close }: { where: Access; close: () => void }) {
  const [query, setQuery] = useState("");
  const results = useRef<HTMLDivElement>(null);
  const status = useQuery({ queryKey: ["status"], queryFn: api.status, staleTime: 10_000 });
  // Logs and Update live under System for admins. Both are still searchable by name.
  const settings = SETTINGS.flatMap((group) => group.items.map((item) =>
    item.to === "/logs" || item.to === "/update" ? { ...item, exceptAdmin: false } : item,
  ));
  const pages = [...DAILY, ...visible([...OCCASIONAL, ...shortcuts, ...settings], where)];
  const matches = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase());
  const items = pages.filter((page) => matches([page.label, page.about, aliases[page.to]].join(" ")));
  const agents = (status.data?.agents ?? []).filter((agent) => matches([agent.displayName, agent.id, agent.headline].join(" ")));
  const row = "workspace-control flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold focus-visible:bg-primary/10";
  return (
    <div className="flex min-h-0 flex-col gap-2 p-3" onKeyDown={(e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const choices = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("input,a"));
      const index = choices.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      choices[(index + (e.key === "ArrowDown" ? 1 : -1) + choices.length) % choices.length]?.focus();
    }}>
      <input data-initial="" type="search" aria-label="Search tools and agents" placeholder="Try Office, quota or an agent’s name" className="input min-h-11 w-full shrink-0 text-base"
        value={query} onChange={(e) => { setQuery(e.target.value); results.current?.scrollTo?.(0, 0); }}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) results.current?.querySelector("a")?.click(); }} />
      <div ref={results} className="min-h-0 overflow-y-auto overscroll-contain p-1">
        {agents.map((agent) => (
          <Link key={agent.id} to="/chat" search={{ agent: agent.id }} className={row} onClick={close}>
            <Dog size={17} className="shrink-0 text-secondary" /><span className="truncate">{agent.displayName || agent.id}</span>
            <span className="ml-auto shrink-0 text-xs font-normal text-base-content/65">New chat</span>
          </Link>
        ))}
        {items.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className={row} onClick={close}>
            <Icon size={17} className="shrink-0 text-secondary" />{label}
            {to === "/agents" && <span className="ml-auto text-xs font-normal text-base-content/65">Office</span>}
          </Link>
        ))}
        {!items.length && !agents.length && <p role="status" className="p-4 text-sm">No matches. Try a shorter name.</p>}
      </div>
    </div>
  );
}
