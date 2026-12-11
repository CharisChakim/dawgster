/**
 * The update page's install action. The release check and progress are shared with the toolbar.
 */

import { useMutation } from "@tanstack/react-query";
import { api } from "@/commons/lib/api";

/**
 * Install: the daemon is about to stop answering, and what happens next is `RestartingCard`'s job.
 *
 * No invalidation here: a refetch fired at the moment of the swap lands in the gap and errors for no purpose. The card
 * polls, which is the same work done at a rhythm that matches how long a restart takes. The uptime first, so the card
 * can tell the process that installed from the one that comes back.
 */
export function useInstall() {
  return useMutation({
    mutationFn: async () => {
      const before = await api.health().then((health) => health.uptime).catch(() => null);
      return { ...(await api.installUpdate()), before };
    },
  });
}
