/**
 * Settings (0.8.24): every page that is set up once and visited when something changes, in groups, each with a line
 * on what it is for, and a search over the names and those lines. It is the menu's Settings, where fourteen links
 * were the menu before; the groups and the lines are `nav.tsx`'s, so the sidebar and this page cannot disagree.
 */

import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronRight, ArrowUpRight, BookOpen, MessagesSquare } from "lucide-react";
import { api } from "@/commons/lib/api";
import { isPairedBox } from "@/commons/lib/api.appliance";
import { COMMUNITY_URL, DOCS_URL } from "@/commons/lib/docs";
import { isAdmin, useMe } from "@/commons/lib/session";
import { SETTINGS, visible, type NavItem } from "@/commons/components/layout/nav";
import { EmptyState, PageHeader } from "@/commons/components/ui/ui";
import { SearchInput } from "@/commons/components/ui/SearchInput";
import { StickyBar } from "@/commons/components/ui/StickyBar";
import { RestartButton } from "@/commons/components/box/RestartButton";

function matches(item: NavItem, words: string): boolean {
  const text = `${item.label} ${item.about ?? ""}`.toLowerCase();
  return words.split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

export default function SettingsPage() {
  // The shell's own queries, asked again by the same keys: answered from the cache, not the daemon.
  const me = useMe();
  const health = useQuery({ queryKey: ["health"], queryFn: api.health, staleTime: 60_000 });
  const where = { admin: isAdmin(me.data ?? null), onBox: isPairedBox(health.data) };
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const groups = SETTINGS.map((group) => ({ group: group.group, items: visible(group.items, where).filter((item) => matches(item, words)) })).filter((group) => group.items.length > 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Manage your accounts, access and server." />
      {/* The search stays at the top of the window while the settings scroll under it. */}
      <StickyBar label="Find a setting">
        <SearchInput value={query} onChange={setQuery} placeholder="Find a setting" className="w-full max-w-md" />
      </StickyBar>
      {where.admin && !words && (
        <div className="flex flex-wrap gap-2">
          <Link to="/models" className="btn btn-primary min-h-11">Connect a provider</Link>
          <Link to="/models" search={{ tab: "quota" }} className="btn min-h-11">Check quota</Link>
          <Link to="/agents" className="btn min-h-11">Manage agents</Link>
        </div>
      )}
      {groups.length === 0 ? (
        <EmptyState pose="searching" title="No setting by that name" description="Try another word, or clear the search to see them all." />
      ) : (
        groups.map(({ group, items }) => (
          <section key={group} className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(9rem,22%)_1fr]">
            <h2 className="font-semibold text-base-content lg:pt-4">{group}</h2>
            <div className="min-w-0 divide-y divide-base-content/10 overflow-hidden rounded-2xl border border-base-content/10 bg-base-100">
              {items.map(({ to, label, icon: Icon, about, badge: Badge }) => (
                <Link key={to} to={to} className="workspace-control group flex items-center gap-3 p-4 focus-visible:-outline-offset-2">
                  <span className="grid size-10 shrink-0 place-items-center rounded-[14px] bg-secondary/10 text-secondary">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="flex items-center gap-2 font-semibold text-base-content">
                      {label}
                      {Badge ? <Badge /> : null}
                    </span>
                    {about && <span className="block text-sm leading-snug text-base-content/65">{about}</span>}
                  </span>
                  <ChevronRight className="shrink-0 text-base-content/50 group-hover:text-secondary" size={18} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
        ))
      )}
      {/* Not a page: a restart (shown to whoever may restart, as on Home), and the manual and the community, which leave the dashboard. */}
      {!words && (
        <div className="flex flex-wrap items-center gap-2.5">
          <RestartButton />
          <a href={`${DOCS_URL}/docs`} target="_blank" rel="noreferrer noopener" className="btn btn-ghost btn-sm gap-1.5">
            <BookOpen size={15} aria-hidden="true" />
            Documentation
            <ArrowUpRight size={13} aria-label="opens in a new tab" />
          </a>
          <a href={COMMUNITY_URL} target="_blank" rel="noreferrer noopener" className="btn btn-ghost btn-sm gap-1.5">
            <MessagesSquare size={15} aria-hidden="true" />
            Community
            <ArrowUpRight size={13} aria-label="opens in a new tab" />
          </a>
        </div>
      )}
    </div>
  );
}
