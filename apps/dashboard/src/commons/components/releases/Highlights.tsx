import { Check, Compass, FolderOpen, Layers, MessageCircle, PawPrint, SlidersHorizontal } from "lucide-react";

export const latest = "2026-12-14";
export const previous = "2026-12-11";

const sections = [
  { heading: "Added", items: [
    { icon: PawPrint, title: "Keep teammates close", text: "Pin a teammate, search by role or pick Needs you to see who is waiting. Open a name for history or use the pencil for a new chat." },
    { icon: SlidersHorizontal, title: "Quota at a glance", text: "Open a provider ring to see your remaining allowance and reset times without leaving the conversation." },
    { icon: PawPrint, title: "Your team on Home", text: "Pick a dog to start a chat or open its history. Home remembers your choice in this browser." },
    { icon: SlidersHorizontal, title: "Provider connections", text: "Open Models to choose a coding app, Nougate or a direct connection. Check the Quota tab for limits your provider reports." },
    { icon: Compass, title: "Find a tool or agent", text: "Use Search or press Ctrl or ⌘ with K. Try “Office”, “quota” or an agent’s name." },
    { icon: Layers, title: "Pages beside chat", text: "Open a page from a reply. Tap the pin to keep it on Home in this browser. On a phone, pages open full screen." },
    { icon: FolderOpen, title: "Files for missions", text: "Choose a model, attach files and start a mission after another finishes." },
    { icon: Check, title: "Server load", text: "Admins can pin the CPU and RAM gauge in System. It appears automatically at 90% usage." },
  ] },
  { heading: "Changed", items: [
    { icon: PawPrint, title: "A new Office for the pack", text: "See who’s busy, resting or waiting for you. Pick a dog to see what they’re doing." },
    { icon: SlidersHorizontal, title: "Model selection", text: "Refresh the list in chat to spot new models. Restore the agent’s defaults in one step." },
  ] },
  { heading: "Fixed", items: [
    { icon: Check, title: "Lower memory during checks", text: "Dawgster checks installed coding apps one at a time and shares the result across open pages." },
    { icon: MessageCircle, title: "Your place in chat", text: "Switch conversations and come back to the message you were reading." },
    { icon: Check, title: "Narrow screens", text: "Chat controls make room for the agent’s name when a page opens alongside it." },
  ] },
];

export function Highlights() {
  return (
    <div className="space-y-5">
      {sections.map(({ heading, items }) => (
        <section key={heading}>
          <h3 className="mb-2 text-xs font-mono font-bold uppercase tracking-wider text-secondary">{heading}</h3>
          <ul className="space-y-3">
            {items.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Icon size={16} aria-hidden="true" />
                </span>
                <div>
                  <h4 className="text-sm font-bold">{title}</h4>
                  <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-base-content/75">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
