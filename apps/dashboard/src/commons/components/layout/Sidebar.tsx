import { PackLinks } from "./PackLinks";
import { FindButton } from "./WorkspaceTools";
/**
 * The whole menu with its names: beside every page from a laptop's width up, and More's sheet on a phone. Its head is
 * Nouride's name and version, its foot the box, who is signed in, the look and signing out. Where it can fold to its
 * icons (`CompactSidebar`, `side-menu-fold.ts`), its head offers that. Inside Nouride Home its last row closes the dashboard: the back
 * gesture walks the dashboard's history, and after a while of moving about it took as many presses to leave.
 */

import { Link } from "@tanstack/react-router";
import { ChevronLeft, LogOut, Moon, PanelLeftClose, RotateCw, Sun } from "lucide-react";
import type { Principal } from "@nouride/wire";
import { Mascot } from "@/commons/components/brand/Mascot";
import { BoxCard } from "@/commons/components/layout/BoxCard";
import { ProviderShortcuts } from "@/commons/components/layout/ProviderShortcuts";
import { SidebarNav } from "@/commons/components/layout/nav";
import { MobileWorkspaceActions, UpdatesLink } from "@/commons/components/layout/WorkspaceHeader";
import { SidebarVersion } from "@/commons/components/layout/SidebarVersion";
import { onChats } from "@/commons/lib/chat-place";
import { HOME_APP_BACK, inHomeApp } from "@/commons/lib/home-app";
import { reloadPage } from "@/commons/lib/reload";
import type { Theme } from "@/commons/lib/theme";
import { cn } from "@/commons/lib/utils";

/** A button at the menu's foot: 40px to a finger in More's sheet, 36px beside the name on a laptop. */
const FOOT = "btn btn-ghost btn-square size-10 text-base-content/70 hover:text-base-content lg:size-9";

/** Nouride's name, its head and its version: the sidebar's head, and the head of More's sheet. */
export function SidebarBrand() {
  return (
    <Link to="/" className="group flex min-h-11 items-center gap-2.5 rounded-xl focus-visible:ring-2 focus-visible:ring-secondary/60">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10">
        <Mascot pose="head" decorative className="w-9 transition-transform duration-150 group-active:scale-95" />
      </span>
      <div className="leading-tight">
        <p className="text-base font-extrabold tracking-tight text-base-content">Dawgster</p>
        <SidebarVersion />
      </div>
    </Link>
  );
}

export function Sidebar({
  pathname,
  where,
  principal,
  theme,
  toggleTheme,
  signOut,
  reload = reloadPage,
  inSheet = false,
  onFold,
  onNavigate,
}: {
  pathname: string;
  where: { admin: boolean; onBox: boolean };
  principal: Principal | null | undefined;
  theme: Theme;
  toggleTheme: () => void;
  /** Absent in a device's session (`Principal.device`): no Sign out is drawn, and nothing in its place. */
  signOut?: (() => void) | undefined;
  /** The dashboard loaded again; a test hands in its own. */
  reload?: () => void;
  /** Drawn in More's sheet on a phone, under the sheet's head. */
  inSheet?: boolean;
  /** Folds the menu to its icons: offered on the pages where it folds (`side-menu-fold.ts`). */
  onFold?: () => void;
  onNavigate?: (() => void) | undefined;
}) {
  const label = principal?.user?.displayName?.trim() ?? "";
  return (
    <div data-team-layout="" className="flex h-full w-full lg:w-[18.75rem]">
      {!inSheet && (
        <div role="group" aria-label="Shortcuts" className="flex h-full w-16 shrink-0 flex-col items-center border-r border-base-content/[0.08] bg-base-300 py-2">
          <FindButton compact />
          <SidebarNav pathname={pathname} where={where} compact />
          {where.admin && <ProviderShortcuts vertical />}
          {onChats(pathname) && <UpdatesLink iconOnly />}
        </div>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:bg-[color-mix(in_srgb,var(--color-base-200)_60%,var(--color-base-300))]">
      {/* In More's sheet, the sheet's own head carries the name and the close (`Sheet`). */}
      {inSheet ? null : (
        <div className="flex h-16 shrink-0 items-center justify-between gap-1 px-3">
          <SidebarBrand />
          {onFold ? (
            <button type="button" className="btn btn-ghost btn-square size-10 text-base-content/70 hover:text-base-content" onClick={onFold} aria-label="Fold the menu to icons" title="Icons only">
              <PanelLeftClose size={18} />
            </button>
          ) : null}
        </div>
      )}
      {inSheet ? <><FindButton /><SidebarNav pathname={pathname} where={where} /></> : <PackLinks />}

      <div className="shrink-0 space-y-2 [@media(max-height:30rem)]:max-h-[45dvh] [@media(max-height:30rem)]:overflow-y-auto border-t border-base-content/[0.07] p-3">
        {inSheet ? <MobileWorkspaceActions admin={where.admin} expanded onNavigate={onNavigate} /> : null}

        <BoxCard admin={where.admin} />
        <div className="flex items-center gap-2 px-1">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary/10 text-xs font-bold text-secondary">
            {(label || principal?.actor || "?").slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-xs font-semibold text-base-content">{label || principal?.actor}</p>
            <p className="text-xs font-medium capitalize text-base-content/65">{principal?.role}</p>
          </div>
          {/* Three beside the name: 36px each on a laptop's menu, where a third at 40px left a name four letters. */}
          <div className="flex shrink-0 items-center">
            <button type="button" className={FOOT} onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to the day look" : "Switch to the night look"} title={theme === "dark" ? "Day look" : "Night look"}>
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {/* A browser's reload, for where there is none: Nouride Home's window, an installed dashboard, a phone. */}
            <button type="button" className={FOOT} onClick={reload} aria-label="Reload the dashboard" title="Reload" data-reload>
              <RotateCw size={16} />
            </button>
            {signOut ? (
              <button type="button" className={cn(FOOT, "hover:bg-error/10 hover:text-error")} onClick={signOut} aria-label="Sign out" title="Sign out">
                <LogOut size={16} />
              </button>
            ) : null}
          </div>
        </div>
        {inHomeApp() && (
          <a href={HOME_APP_BACK} className="btn btn-ghost h-10 min-h-10 w-full justify-start gap-2 px-2 text-sm font-medium text-base-content/70 hover:text-base-content">
            <ChevronLeft size={18} aria-hidden="true" />
            Back to Nouride Home
          </a>
        )}
      </div>
      </div>
    </div>
  );
}
