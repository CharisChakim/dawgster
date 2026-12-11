import { createFileRoute } from "@tanstack/react-router";
import AutomationsPage from "@/modules/automations/index.page";
import { parseStart, type StartFilter } from "@/modules/automations/lib/list";

export const Route = createFileRoute("/workflows")({
  validateSearch: (search): { start?: Exclude<StartFilter, "all"> } => {
    const start = parseStart(search.start);
    return start === "all" ? {} : { start };
  },
  component: WorkflowsRoute,
});

function WorkflowsRoute() {
  const { start } = Route.useSearch();
  const navigate = Route.useNavigate();
  return <AutomationsPage workflows start={start ?? "all"} onStart={(next) => void navigate({ search: next === "all" ? {} : { start: next }, replace: true })} />;
}
