import { createFileRoute } from "@tanstack/react-router";
import AutomationPage from "@/modules/automations/automation.page";

export const Route = createFileRoute("/automations/$id")({
  validateSearch: (search): { from?: "workflows" } => search.from === "workflows" ? { from: "workflows" } : {},
  component: AutomationRoute,
});

function AutomationRoute() {
  const { id } = Route.useParams();
  return <AutomationPage id={id} workflow={Route.useSearch().from === "workflows"} />;
}
