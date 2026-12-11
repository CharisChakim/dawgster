import { BookOpenText, ChartNoAxesColumnIncreasing, Gauge, LayoutGrid, LockKeyhole, PawPrint, SlidersHorizontal, Workflow } from "lucide-react";

const CHANGES = [
  {
    icon: SlidersHorizontal,
    title: "Model picker in chat",
    detail: "Open the model menu to browse or search the agent’s catalog. Pick a model or adjust reasoning effort for this conversation.",
  },
  {
    icon: ChartNoAxesColumnIncreasing,
    title: "Usage reports",
    detail: "Review model usage and estimated API costs over 7 or 30 days. Filter by agent and see the models used.",
  },
  {
    icon: Workflow,
    title: "Workflows and schedules",
    detail: "Open Workflows or Automations from the sidebar. Start with a review or handoff template, and see when scheduled work will run.",
  },
  {
    icon: LayoutGrid,
    title: "Workspace and conversations",
    detail: "Open updates from the chat sidebar. Each agent panel brings chat history and files together.",
  },
  {
    icon: Gauge,
    title: "Provider quota",
    detail: "See account quota rings in the sidebar and the phone header. Open a ring for reset times and refresh the account directly. Two rings show the five-hour and weekly quotas when both are reported.",
  },
  {
    icon: PawPrint,
    title: "A customizable Office",
    detail: "The chat, Office, and Dawgster mascot share the same character style. Agents glance around and blink. Change a coat, outfit, or accessories on the agent’s Look tab.",
  },
  {
    icon: LockKeyhole,
    title: "Vault permissions",
    detail: "Grant secrets to specific commands. All-command access requires separate system users for agents and a key stored outside the installation.",
  },
];

export function Changelog() {
  return (
    <section id="changelog" tabIndex={-1} aria-labelledby="changelog-heading" className="scroll-mt-4 space-y-3 focus:outline-none">
      <h2 id="changelog-heading" className="text-xl font-bold tracking-tight">Changelog</h2>
      <article className="card card-border gap-0 overflow-hidden border-base-content/10 bg-base-100 shadow-soft">
        <header className="flex items-start gap-3 border-b border-base-content/10 bg-primary/8 p-4 sm:gap-4 sm:p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-base-content">
            <BookOpenText size={19} aria-hidden="true" />
          </span>
          <div>
            <h3 className="font-semibold">Development preview</h3>
            <time dateTime="2026-12-11" className="mt-0.5 block text-xs text-base-content/65">December 11, 2026</time>
          </div>
        </header>
        <ul className="divide-y divide-base-content/8 px-4 sm:px-5">
          {CHANGES.map(({ icon: Icon, title, detail }) => (
            <li key={title} className="flex items-start gap-3.5 py-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-base-200 text-base-content/80">
                <Icon size={17} aria-hidden="true" />
              </span>
              <div>
                <h4 className="text-sm font-semibold">{title}</h4>
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-base-content/70">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </article>
    </section>
  );
}
