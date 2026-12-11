/**
 * Home's greeting: the Dawgster mascot, the person's name, one line on
 * what is going on, and the main action, a new chat.
 */

import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Dog, MessageSquarePlus } from "lucide-react";
import type { ReactNode } from "react";
import { Mascot } from "@/commons/components/brand/Mascot";

/** The greeting for the hour it is where the person is, and whether it is the night's. */
export function greetingAt(hour: number): { words: string; night: boolean } {
  if (hour >= 5 && hour < 12) return { words: "Good morning", night: false };
  if (hour >= 12 && hour < 18) return { words: "Good afternoon", night: false };
  if (hour >= 18 && hour < 22) return { words: "Good evening", night: false };
  return { words: "Good night", night: true };
}

export function Hero({ name, line, aside, agentId, hour = new Date().getHours() }: { name: string; line: string; aside?: ReactNode; agentId?: string; hour?: number }) {
  const { words, night } = greetingAt(hour);
  return (
    <section className="hero-soft overflow-hidden rounded-2xl border border-base-content/10">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-4 py-5 sm:gap-x-8 sm:px-7 sm:py-6 xl:px-8">
        <div className="min-w-0 space-y-2 sm:space-y-3">
          <h1 className="text-[clamp(1.5rem,3.2vw,2.75rem)] font-extrabold leading-[1.1] tracking-[-0.04em] text-base-content [overflow-wrap:anywhere]">
            {words}
            {name ? `, ${name}` : ""}
          </h1>
          {line && <p className="max-w-lg text-sm leading-relaxed text-base-content/75 sm:text-base">{line}</p>}
        </div>
        <Mascot pose={night ? "goodNight" : "waving"} decorative className="row-span-1 w-20 shrink-0 sm:row-span-2 sm:w-36 lg:w-40" />
        <div className="col-span-2 flex flex-wrap gap-2 pt-4 sm:col-span-1 sm:pt-5">
          <Link to="/chat" search={agentId ? { agent: agentId } : {}} className="workspace-control workspace-primary btn btn-primary gap-2">
            <MessageSquarePlus size={17} aria-hidden="true" /> New chat
          </Link>
          <Link to="/agents" className="workspace-control btn btn-ghost gap-2 border border-base-content/10 bg-base-100/65 hover:bg-base-100">
            <Dog size={17} aria-hidden="true" /> Open Office <ArrowUpRight size={13} className="hidden text-base-content/65 sm:block" aria-hidden="true" />
          </Link>
        </div>
      </div>
      {aside && <div className="border-t border-base-content/[0.08] bg-base-100/65 px-4 py-2.5 sm:px-7 xl:px-9">{aside}</div>}
    </section>
  );
}
