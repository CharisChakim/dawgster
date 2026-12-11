import { createFileRoute } from "@tanstack/react-router";
import UsagePage from "@/modules/usage/index.page";

type UsageSearch = { days?: 30; agent?: string };

export const Route = createFileRoute("/usage")({
  validateSearch: (search): UsageSearch => ({
    ...(Number(search.days) === 30 ? { days: 30 } as const : {}),
    ...(typeof search.agent === "string" && search.agent.length > 0 && search.agent.length <= 128 ? { agent: search.agent } : {}),
  }),
  component: UsageRoute,
});

function UsageRoute() {
  const { days, agent } = Route.useSearch();
  const navigate = Route.useNavigate();
  return <UsagePage days={days ?? 7} agent={agent} onFilter={(nextDays, nextAgent) => void navigate({
    search: { ...(nextDays === 30 ? { days: 30 } : {}), ...(nextAgent ? { agent: nextAgent } : {}) },
    replace: true,
  })} />;
}
