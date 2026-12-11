import { createFileRoute } from "@tanstack/react-router";
import ChatPage from "@/modules/chat/index.page";
import { parseChatSearch, type ChatSearch } from "@/commons/lib/start-with";

/** An agent for a new chat, an optional draft, and a shortcut to that agent's History. */
export const Route = createFileRoute("/chat/")({
  validateSearch: (search: Record<string, unknown>): ChatSearch => parseChatSearch(search),
  component: ChatIndexRoute,
});

function ChatIndexRoute() {
  const { agent, draft, history } = Route.useSearch();
  return <ChatPage {...(agent ? { agent } : {})} {...(draft ? { draft } : {})} showHistory={Boolean(history)} />;
}
