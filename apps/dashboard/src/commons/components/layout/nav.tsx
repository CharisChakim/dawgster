/**
 * The menu, by how often a page is opened (0.8.24). Four a person uses every day and
 * always sees, two now and then, and everything set up once behind Settings:
 *
 * - **Home, Chats, Work, Agents.** Work holds what agents do without anyone in the chat: what waits for an answer,
 *   automations (work a clock, another app or a person starts), missions and helpers, under one badge. Agents holds the Office, the same agents drawn as cats.
 * - **Skills, Connectors, Memory.** Connectors is the library of outside tools, switched on per agent as skills are.
 *   Memory holds what the agents know, and the people and groups they know it about.
 * - **Settings**, a page of its own that lists the configuration pages. The menu marks Settings while visiting one.
 *
 * The same sections on a phone: the first four in the tab bar, the rest in More. The manual is not in it: it is at the
 * foot of Settings, and a menu entry that leaves the dashboard was one more line for something opened rarely.
 */

import { Link } from "@tanstack/react-router";
import { useRef, type ComponentType } from "react";
import {
  ArrowLeftRight,
  Activity,
  ChartNoAxesColumnIncreasing,
  Blocks,
  Box,
  Brain,
  Dog,
  Cpu,
  CalendarClock,
  Download,
  LayoutDashboard,
  KeyRound,
  MessageSquare,
  Plug,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Globe,
  Target,
  UserCog,
  Users,
  Wrench,
  Workflow,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PackLinks } from "./PackLinks";
import { NavHighlight } from "@/commons/components/layout/NavHighlight";
import { useNeedsYou, workWaiting } from "@/commons/hooks/use-needs-you";
import { cn } from "@/commons/lib/utils";

export interface NavItem {
  to: string;
  label: string;
  /** A Lucide icon, or anything drawn the same way. */
  icon: LucideIcon | ComponentType<{ size?: number; className?: string }>;
  /** The other pages this one's section holds: the item is the page you are on while one of them is. */
  holds?: string[];
  /** Something waiting there, drawn after the label — and nothing when nothing is. */
  badge?: ComponentType;
  adminOnly?: boolean;
  /** Left out for an admin, who reaches the page another way: Logs is a tab of System for them. */
  exceptAdmin?: boolean;
  /**
   * Shown only on a paired Box. My Box is served by the appliance plugin, which is active only on a box it was flashed
   * onto — the same Pro edition in a pod has nothing behind the page.
   */
  boxOnly?: boolean;
  /** A line under its name on the Settings page: what the page is for, in a person's words. */
  about?: string;
}

/** A count in the needs-you pink: something here waits for the person. */
function NeedsBadge({ n, label }: { n: number; label: string }) {
  if (n === 0) return null;
  return (
    <span className="badge badge-sm ml-auto border-0 bg-accent/15 px-1.5 font-mono font-semibold text-accent" title={label}>
      {n}
    </span>
  );
}

function WorkBadge() {
  const waiting = workWaiting(useNeedsYou());
  return <NeedsBadge n={waiting} label={`${waiting} waiting for your answer`} />;
}

function ToolsBadge() {
  const { skills, facts, documents } = useNeedsYou();
  const count = skills + facts + documents.reduce((sum, one) => sum + one.count, 0);
  return <NeedsBadge n={count} label={`${count} waiting for review`} />;
}

function SkillsBadge() {
  const { skills } = useNeedsYou();
  return <NeedsBadge n={skills} label={`${skills} waiting for review`} />;
}

function MemoryBadge() {
  const { facts, documents } = useNeedsYou();
  const n = facts + documents.reduce((sum, one) => sum + one.count, 0);
  return <NeedsBadge n={n} label={`${n} waiting for your review`} />;
}

function AccessBadge() {
  const { requests } = useNeedsYou();
  return <NeedsBadge n={requests} label={`${requests} waiting to be approved`} />;
}

/** Every day, always in view: on a phone, the tab bar. */
export const DAILY: NavItem[] = [
  { to: "/", label: "Home", icon: LayoutDashboard },
  { to: "/chat", label: "Chats", icon: MessageSquare },
  { to: "/work", label: "Work", icon: Target, holds: ["/missions", "/jobs"], badge: WorkBadge },
  { to: "/agents", label: "Agents", icon: Dog, holds: ["/workspace"] },
];

/** Now and then. */
export const OCCASIONAL: NavItem[] = [
  { to: "/automations", label: "Automations", icon: CalendarClock },
  { to: "/workflows", label: "Workflows", icon: Workflow },
  { to: "/usage", label: "Usage", icon: ChartNoAxesColumnIncreasing, adminOnly: true },
  { to: "/skills", label: "Skills", icon: Wrench, badge: SkillsBadge },
  // Under Skills, the same shape: one library of outside tools, switched on per agent.
  { to: "/mcp", label: "Connectors", icon: Plug },
  { to: "/memories", label: "Memory", icon: Brain, holds: ["/people", "/groups"], badge: MemoryBadge },
  // An admin's: what the machine is using, what Nouride logged, the files it keeps and its update, as four tabs.
  { to: "/system", label: "System", icon: Activity, holds: ["/files", "/update", "/logs"], adminOnly: true },
];

/**
 * Set up once and visited when something changes, in the groups the Settings page shows them in. Each group's
 * order is the order a person setting up a box meets them.
 */
export const SETTINGS: { group: string; items: NavItem[] }[] = [
  {
    group: "Models and keys",
    items: [
      // Nougate's page is opened from Models, where its two providers are: Models is the page you are on there.
      { to: "/models", label: "Models", icon: Cpu, adminOnly: true, holds: ["/llm-gateway"], about: "Connect a provider, sign in to a subscription, set up Nougate or check your quota." },
      { to: "/secrets", label: "Vault", icon: KeyRound, adminOnly: true, about: "Passwords and keys the agents use, kept encrypted on this box." },
    ],
  },
  {
    group: "Reaching out",
    items: [
      { to: "/integrations", label: "Integrations", icon: Blocks, adminOnly: true, about: "Other apps that use this box's agents." },
      { to: "/web-search", label: "Web Search", icon: Search, adminOnly: true, about: "Which search service the agents look things up with." },
    ],
  },
  {
    group: "People and sign-in",
    items: [
      { to: "/access", label: "Access", icon: ShieldCheck, badge: AccessBadge, about: "Who may talk to the agents, and who is asking to." },
      // Beside Access: the agents nobody asks for a code, and the people who wrote to each, one agent at a time.
      { to: "/open-agents", label: "Open agents", icon: Globe, about: "The agents anyone may write to: who wrote to each, and who it keeps out." },
      { to: "/users", label: "Users", icon: Users, adminOnly: true, about: "Who can sign in to this dashboard." },
      { to: "/account", label: "My Account", icon: UserCog, about: "Your name and your password." },
    ],
  },
  {
    group: "This box",
    items: [
      { to: "/box", label: "My Box", icon: Box, adminOnly: true, boxOnly: true, about: "The box itself: its network, its storage and its updates." },
      { to: "/logs", label: "Logs", icon: ScrollText, exceptAdmin: true, about: "What the agents and the box did, line by line, for when something went wrong." },
      // A tab of System for an admin, as Logs is; for anyone else it is here, where it always was.
      { to: "/update", label: "Update", icon: Download, exceptAdmin: true, about: "Read what changed in Dawgster and check the running version." },
      { to: "/transfer", label: "Export and import", icon: ArrowLeftRight, adminOnly: true, about: "Move a Dawgster installation between machines." },
    ],
  },
];

/** Where the Settings page itself lives. */
export const SETTINGS_HOME = "/settings";

/** Whether `item` is the page you are on: its own address or one under it, or a page its section holds. */
export function isCurrent(item: Pick<NavItem, "to" | "holds">, pathname: string): boolean {
  const under = (to: string) => (to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`));
  return under(item.to) || (item.holds ?? []).some(under);
}

/** The pages this person may see: what is for admins, for a paired box or for a hosted gateway, only there. */
export function visible(items: NavItem[], where: { admin: boolean; onBox: boolean }): NavItem[] {
  return items.filter((item) => (!item.adminOnly || where.admin) && (!item.exceptAdmin || !where.admin) && (!item.boxOnly || where.onBox));
}

const ITEM = "workspace-control flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm lg:min-h-9";

/** The rail uses an icon and an accessible name, with the count at its corner. */
const TILE = "workspace-control relative grid size-10 shrink-0 place-items-center rounded-xl";

function NavLink({ item, pathname, compact = false }: { item: NavItem; pathname: string; compact?: boolean }) {
  const { to, label, icon: Icon, badge: Badge } = item;
  const current = isCurrent(item, pathname);
  if (compact) {
    return (
      <Link
        to={to}
        activeOptions={{ exact: true }}
        aria-current={current ? "page" : undefined}
        aria-label={label}
        title={label}
        className={cn(TILE, current ? "font-semibold text-secondary" : "font-medium text-base-content/70 hover:bg-base-content/[0.05] hover:text-base-content")}
      >
        <Icon size={20} className="shrink-0" aria-hidden="true" />
        {Badge ? (
          <span className="absolute -top-1 -right-1 [&_.badge]:ml-0">
            <Badge />
          </span>
        ) : null}
      </Link>
    );
  }
  return (
    <Link
      to={to}
      activeOptions={{ exact: true }}
      aria-current={current ? "page" : undefined}
      className={cn(ITEM, current ? "font-semibold text-secondary" : "font-medium text-base-content/70 hover:bg-base-content/[0.05] hover:text-base-content")}
    >
      <Icon size={17} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {Badge ? <Badge /> : null}
    </Link>
  );
}

/**
 * The menu itself, the sidebar's and More's: the page you are on is marked by the one highlight under the items, which
 * moves to the item you open. In More, the daily four are left out: the tab bar under it has them.
 */
export function SidebarNav({ pathname, where, compact = false }: { pathname: string; where: { admin: boolean; onBox: boolean }; compact?: boolean }) {
  const nav = useRef<HTMLElement>(null);
  const settingsPages = SETTINGS.flatMap((group) => visible(group.items, where)).flatMap((item) => [item.to, ...(item.holds ?? [])]);
  const settings: NavItem = { to: SETTINGS_HOME, label: "Settings", icon: Settings, badge: AccessBadge, holds: settingsPages };
  const tools = visible(OCCASIONAL, where);
  if (compact) {
    return (
      <nav ref={nav} aria-label="Menu" className="relative isolate flex min-h-16 w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-2 py-2">
        <NavHighlight nav={nav} />
        {[...DAILY, ...visible(OCCASIONAL, where), settings].map((item) => (
          <NavLink key={item.to} item={item} pathname={pathname} compact />
        ))}
      </nav>
    );
  }
  return (
    <nav ref={nav} aria-label="Menu" className="relative isolate flex-1 space-y-3 overflow-y-auto px-3 py-2">
      <NavHighlight nav={nav} />
      <div className="space-y-0.5 max-lg:hidden">
        {DAILY.map((item) => (
          <NavLink key={item.to} item={item} pathname={pathname} />
        ))}
      </div>
      <NavLink item={settings} pathname={pathname} />
      <details open={tools.some((item) => isCurrent(item, pathname))} className="group/tools space-y-1 border-y border-base-content/10 py-1">
        <summary className="min-h-11 cursor-pointer rounded-xl px-3 py-3 text-sm font-medium text-base-content/80 hover:bg-base-content/5">
          Tools <span className="float-right flex gap-1 group-open/tools:hidden"><ToolsBadge /></span>
        </summary>
        {tools.map((item) => <NavLink key={item.to} item={item} pathname={pathname} />)}
      </details>
      {!pathname.startsWith("/chat") && <PackLinks />}
    </nav>
  );
}
