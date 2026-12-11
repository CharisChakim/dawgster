import { createFileRoute, useLocation } from "@tanstack/react-router";
import ModelsPage from "@/modules/models/index.page";

/** A coding CLI's id, as a link names it: never anything else read from the address. */
const CLI_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export interface ModelsWhere {
  tab?: "clis" | "quota";
  /** The coding CLI whose row is open. */
  cli?: string;
}

export const Route = createFileRoute("/models")({
  // The tab and the open CLI stay in the address. A quota link can also name an account card by its hash.
  validateSearch: (search: Record<string, unknown>): ModelsWhere => {
    const cli = typeof search.cli === "string" && CLI_ID.test(search.cli) ? search.cli : undefined;
    if (cli) return { tab: "clis", cli };
    return search.tab === "clis" || search.tab === "quota" ? { tab: search.tab } : {};
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { tab, cli } = Route.useSearch();
  const account = useLocation({ select: (location) => location.hash });
  const navigate = Route.useNavigate();
  return <ModelsPage tab={tab} cli={cli} account={account} onWhere={(where) => void navigate({ search: where, replace: true })} />;
}
