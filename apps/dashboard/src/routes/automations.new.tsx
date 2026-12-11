import { createFileRoute } from "@tanstack/react-router";
import NewAutomationPage from "@/modules/automations/new.page";
import { parseStart, type StartFilter } from "@/modules/automations/lib/list";
import { parseWorkflowTemplate, type WorkflowTemplate } from "@/modules/automations/lib/workflow";

export const Route = createFileRoute("/automations/new")({
  validateSearch: (search): { start?: Exclude<StartFilter, "all">; template?: WorkflowTemplate } => {
    const start = parseStart(search.start);
    const template = parseWorkflowTemplate(search.template);
    return { ...(start === "all" ? {} : { start }), ...(template ? { template } : {}) };
  },
  component: NewAutomationRoute,
});

function NewAutomationRoute() {
  const { start, template } = Route.useSearch();
  return <NewAutomationPage key={template ?? start ?? "new"} start={start} template={template} />;
}
