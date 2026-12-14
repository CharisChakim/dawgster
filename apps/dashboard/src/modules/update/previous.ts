import { ChartNoAxesColumnIncreasing, Gauge, LayoutGrid, LockKeyhole, PawPrint, SlidersHorizontal, Workflow } from "lucide-react";

export const PREVIOUS = [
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
