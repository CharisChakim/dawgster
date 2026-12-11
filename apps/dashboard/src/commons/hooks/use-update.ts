/**
 * One release check per page load, shared by the workspace toolbar and update page.
 *
 * ## Why it does not re-check on its own
 *
 * It used to, on every mount — so walking between Overview and Chat and back asked the release
 * channel three times, and a transfer in flight asked it once a second. That is the shape that
 * exhausted an hourly API budget in under a minute, and it bought nothing: releases are
 * published a few times a week, and there is a button for the impatient.
 *
 * So the check runs when the app loads and then stays put. `staleTime: Infinity` with every
 * automatic refetch switched off means exactly one request per page load; **Check again** is
 * the only thing that asks for another, and a full browser reload is the other.
 *
 * Three places share the check — the sidebar's version line, Home's badge and Your box, and the update
 * page. Transfer progress takes a separate endpoint so following it never asks the channel.
 */

import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { api } from "@/commons/lib/api";
import type { UpdateDownload, UpdateStatus } from "@nouride/wire";

export const UPDATE_QUERY_KEY = ["update"] as const;
export const UPDATE_PROGRESS_KEY = ["update", "progress"] as const;
const WHILE_DOWNLOADING_MS = 1_000;

export function useUpdate(): UseQueryResult<UpdateStatus> {
  const status = useQuery<UpdateStatus>({
    queryKey: UPDATE_QUERY_KEY,
    queryFn: () => api.updateStatus(),
    /**
     * Asked once, when the app loads.
     *
     * Every automatic refetch is off by name rather than by leaving a default in place, because
     * the defaults are the ones that caused the problem: a refetch on mount fires on every
     * navigation, and one on window focus fires every time somebody switches back to the tab.
     */
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: false,
    // A failed check must not retry three times behind a spinner: the common failure is a box
    // that cannot reach the channel at all, and the answer to that is a sentence, not a wait.
    retry: false,
  });

  useDownloadProgress(badgeState(status.data) === "downloading");
  return status;
}

/** The update page checks the transfer on arrival. Outside it, poll only during a known download. */
export function useDownloadProgress(enabled = true): UseQueryResult<{ download: UpdateDownload }> {
  const client = useQueryClient();
  return useQuery({
    queryKey: UPDATE_PROGRESS_KEY,
    enabled,
    queryFn: async () => {
      const progress = await api.updateProgress();
      if (progress.download) {
        client.setQueryData<UpdateStatus>(UPDATE_QUERY_KEY, (status) => status && { ...status, download: progress.download });
      }
      return progress;
    },
    refetchInterval: (query) =>
      query.state.data?.download?.status === "downloading" ? WHILE_DOWNLOADING_MS : false,
    retry: false,
  });
}

export type UpdateBadgeState =
  | "checking"
  | "unreachable"
  | "unsupported"
  | "current"
  | "available"
  | "downloading"
  | "paused"
  | "ready";

/** Older daemons can check an upstream channel from source, although a checkout cannot install from it. */
export function canCheckUpdates(status: UpdateStatus): boolean {
  return status.supported && status.install?.compiled !== false;
}

/** Reflect the offered release. A staged artifact can refer to a different release after switching tracks. */
export function badgeState(status: UpdateStatus | undefined): UpdateBadgeState {
  if (!status) return "checking";
  if (!canCheckUpdates(status)) return "unsupported";
  if (status.error || !status.check || !status.download) return "unreachable";
  if (!status.check.newer) return "current";

  const download = status.download;
  if (download.tag === status.check.latest) {
    if (download.status === "ready") return "ready";
    if (download.status === "downloading") return "downloading";
    if (download.status === "paused") return "paused";
  }
  return "available";
}

/**
 * `basic` is what the build calls itself; **Community** is what a person calls it.
 *
 * Two names for one thing, and the split is deliberate rather than sloppy: the build flag and
 * the artifact names are machine identifiers that appear in URLs and CI, and the word somebody
 * reads on a dashboard should be the name of the edition they were given. Nothing user-facing
 * ever says `basic`, and nothing machine-facing ever says `Community`.
 *
 * The three are the whole set. During an update this page can be talking to the build before, which is 0.8.0 or
 * later and says one of them too; an edition this does not know is shown as it is, not hidden.
 */
export function editionLabel(edition: string): string {
  if (edition === "basic") return "Community";
  if (edition === "router") return "Router";
  if (edition === "pro") return "Pro";
  return edition;
}
