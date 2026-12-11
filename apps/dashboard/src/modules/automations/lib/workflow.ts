import type { Draft } from "./draft";

export const WORKFLOW_TEMPLATES = [
  { id: "review", title: "Review and approve", description: "Prepare a brief, review it, then finish the response." },
  { id: "handoff", title: "Agent handoff", description: "Pass one step's output to another agent for review or revision." },
] as const;

export type WorkflowTemplate = "blank" | typeof WORKFLOW_TEMPLATES[number]["id"];

export function parseWorkflowTemplate(value: unknown): WorkflowTemplate | undefined {
  return value === "blank" || value === "review" || value === "handoff" ? value : undefined;
}

export function workflowDraft(base: Draft, template: WorkflowTemplate): Draft {
  const draft: Draft = { ...base, start: "manual", list: true, delivery: { mode: "none" } };
  if (template === "blank") return draft;
  if (template === "handoff") return {
    ...draft,
    name: "Agent handoff",
    steps: [
      { id: "s1", kind: "agentTurn", name: "Prepare a draft", message: "Prepare a short draft for this workflow. Replace this instruction with what you want prepared." },
      { id: "s2", kind: "agentTurn", name: "Review the draft", message: "Review the previous step's draft for omissions and propose a revised version." },
    ],
  };
  return {
    ...draft,
    name: "Review and approve",
    steps: [
      { id: "s1", kind: "agentTurn", name: "Prepare a brief", message: "Prepare a brief for review. Replace this instruction with the subject and information to review." },
      { id: "s2", kind: "approval", ask: "Continue with this brief?" },
      { id: "s3", kind: "agentTurn", name: "Finalize the brief", message: "Turn the approved brief into a final response. Keep it in the run result." },
    ],
  };
}
