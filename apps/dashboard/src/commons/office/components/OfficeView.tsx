/** Each dog's keyboard button follows it around the room. The list below still works with the map closed. */
import { useQuery } from "@tanstack/react-query";
import { Crown } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "@/commons/lib/api";
import { ErrorNote } from "@/commons/components/ui/ui";
import { looksOf } from "@/commons/cat/look";
import { layoutOffice, NAME_TOP, scaleFor, STACK_BELOW, type Status } from "@/commons/office/lib/layout";
import { OfficeHeader } from "./OfficeHeader";
import { OfficeScene } from "@/commons/office/lib/scene";
import { roster } from "@/commons/office/lib/roster";
import { statusOf } from "@/commons/office/lib/status";
import { useOfficeTheme, useReducedMotion, useVisible } from "@/commons/office/lib/hooks";

/** How often the page reads the statuses while it is seen: a few hundred bytes. */
const POLL_MS = 5_000;
/** The Office uses the same draw budget for walking, status bubbles and glances. */
const FRAME_MS = 80;

const WORDS: Record<Status, string> = { working: "working", waiting: "waiting for you", idle: "idle", asleep: "asleep" };

export function OfficeView({ selected, onSelect }: { selected: string | null; onSelect: (agentId: string | null) => void }) {
  const mapId = useId();
  const [expanded, setExpanded] = useState(true);
  const visible = useVisible() && expanded;
  const status = useQuery({ queryKey: ["status"], queryFn: api.status, refetchInterval: visible ? POLL_MS : false });
  const everyone = useMemo(() => status.data?.agents ?? [], [status.data]);
  const orchestrator = status.data?.orchestrator ?? null;
  // At most `IN_OFFICE` here, the orchestrator always among them; the rest counted, in another office.
  const { here: agents, away } = useMemo(() => roster(everyone, orchestrator), [everyone, orchestrator]);
  const theme = useOfficeTheme();
  const still = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<OfficeScene | null>(null);
  const homes = useRef<Map<string, number>>(new Map());
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const box = useRef<HTMLDivElement>(null);
  // The page column's width: the rooms side by side where it holds them, one above another on a phone.
  const [boxWidth, setBoxWidth] = useState(1_088);
  const stacked = boxWidth < STACK_BELOW;

  // From every agent, not only those here: an agent's look must not change with who else is in this office, nor
  // differ from its Look tab, which reads them all.
  const looks = useMemo(() => looksOf(everyone), [everyone]);
  const layout = useMemo(
    () => layoutOffice(agents.map((agent) => ({ id: agent.id, status: statusOf(agent), lead: agent.id === orchestrator })), homes.current, away.length, stacked),
    [agents, orchestrator, away.length, stacked],
  );
  const scale = scaleFor(boxWidth, layout.width, stacked);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;

  // A name stays under its furniture. Hide it during a walk so it cannot cover another dog's label.
  const placeButtons = (now: number) => {
    for (const [id, button] of buttons.current) {
      const at = scene.current?.positionOf(id, now);
      if (!at) continue;
      button.style.left = `${(at.x + 4) * scaleRef.current}px`;
      button.toggleAttribute("data-walking", !!scene.current?.walking(id, now));
      button.style.top = `${at.y * scaleRef.current}px`;
    }
  };

  // As large as the page's width holds (`scaleFor`), and laid out for it.
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    if (element.clientWidth > 0) setBoxWidth(element.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => { if (entry?.contentRect.width) setBoxWidth(entry.contentRect.width); });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Before the page is painted, so a new button is never seen where it is not.
  useLayoutEffect(() => {
    if (!canvas.current) return;
    scene.current ??= new OfficeScene(canvas.current);
    const now = performance.now();
    scene.current.update(
      layout,
      agents.map((agent) => ({ id: agent.id, status: statusOf(agent), unavailable: !!agent.activity?.unavailable, look: looks.get(agent.id)! })),
      now,
      still || !visible,
    );
    homes.current = layout.homes;
    if (!visible) return;
    scene.current.draw(now, theme, !still);
    placeButtons(now);
  }, [layout, agents, looks, theme, still, visible, scale]);

  // Frames while the tab is seen. Reduced motion draws only when the layout or an agent's status changes.
  useEffect(() => {
    if (still || !visible) return;
    const handle = window.setInterval(() => {
      const now = performance.now();
      if (scene.current?.draw(now, theme, true)) placeButtons(now);
    }, FRAME_MS);
    return () => window.clearInterval(handle);
  }, [still, visible, theme]);

  // Who in the other office is waiting for you: a status nobody can see there must still be said.
  const awayWaiting = away.filter((agent) => statusOf(agent) === "waiting").length;

  return (
    <div className="min-w-0 space-y-2" data-office>
      <OfficeHeader agents={agents} mapId={mapId} expanded={expanded} toggle={() => setExpanded((open) => !open)} />
      {/* Said only where this office does not hold everyone: how many are elsewhere, and who there waits for you. */}
      {status.data && away.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5" data-office-count>
          <span className="badge badge-sm badge-ghost font-mono">
            {everyone.length} {everyone.length === 1 ? "agent" : "agents"}
          </span>
          <span className="badge badge-sm badge-ghost font-mono">{agents.length} here</span>
          <span className="badge badge-sm badge-ghost font-mono">{away.length} in another office</span>
          {awayWaiting > 0 ? <span className="badge badge-sm badge-warning font-mono">{awayWaiting} of them waiting for you</span> : null}
        </div>
      ) : null}
      {status.error && !status.data ? <ErrorNote error={status.error} /> : null}
      {status.error && status.data ? <p role="status" className="text-sm text-warning">Couldn’t refresh the office. Showing the last known activity.</p> : null}
      <div ref={box} id={mapId} hidden={!expanded} data-office-map className="min-w-0 overflow-x-clip [contain:inline-size]">
        <div className="relative mx-auto transition-none" style={{ width: layout.width * scale, height: layout.height * scale }}>
          <canvas
            ref={canvas}
            className="block transition-none rounded-2xl ring-1 ring-base-content/10 shadow-xs"
            style={{ width: layout.width * scale, height: layout.height * scale }}
            aria-hidden="true"
          />
          {agents.map((agent) => {
            const spot = layout.places.get(agent.id);
            if (!spot) return null;
            // Stretch the hit area equally on both sides of the sprite. The next sofa seat starts 32 units away.
            const hitWidth = spot.furniture === "sofa" ? 30 : 46;
            const label = `${agent.displayName}, ${WORDS[statusOf(agent)]}${agent.activity?.unavailable ? `, cannot work: ${agent.activity.unavailable}` : ""}`;
            return (
              <button
                key={agent.id}
                ref={(element) => {
                  if (element) buttons.current.set(agent.id, element);
                  else buttons.current.delete(agent.id);
                }}
                type="button"
                aria-label={label}
                title={label}
                aria-pressed={selected === agent.id}
                onClick={() => onSelect(selected === agent.id ? null : agent.id)}
                className="group/agent absolute flex cursor-pointer transition-none flex-col items-center justify-end rounded-lg focus-visible:outline-2 focus-visible:outline-primary"
                style={{
                  left: (spot.x + 4) * scale, top: spot.y * scale,
                  width: hitWidth * scale, marginLeft: (24 - hitWidth) * scale / 2, height: 32 * scale,
                }}
              >
                <span
                  className={`absolute w-max truncate rounded-full bg-base-100 px-1 font-semibold leading-[1.35] text-base-content shadow-xs ring-1 ring-base-content/10 group-hover/agent:ring-primary group-aria-pressed/agent:bg-base-content group-aria-pressed/agent:text-base-100 group-data-walking/agent:invisible ${scale < 1.5 ? "text-[10px]" : "text-[11px]"}`}
                  style={{ top: NAME_TOP * scale, maxWidth: "100%" }}
                  data-name
                >
                  {/* The same crown the other pages give the orchestrator. */}
                  {agent.id === orchestrator ? <Crown size={scale < 2 ? 8 : 9} className="mr-0.5 inline-block align-[-1px]" aria-label="Team lead" /> : null}
                  {agent.displayName}
                </span>
              </button>
            );
          })}
        </div>
        {agents.length === 0 && status.data ? <p className="text-base-content/70 mt-4 text-sm">No agents yet: the office is empty.</p> : null}
      </div>
      {expanded && agents.length > 0 ? <p className="text-center text-xs text-base-content/70">Select a dog to see its activity or open a chat.</p> : null}
    </div>
  );
}
