import { useQuery } from "@tanstack/react-query";
import { api } from "@/commons/lib/api";
import type { ProviderProfileView } from "@nouride/wire";

/** A gateway sign-in can change behind an open dashboard. Recheck when returning to the picker. */
export function useProviderModels(profile?: ProviderProfileView) {
  const name = profile?.name ?? "";
  return useQuery({
    queryKey: ["provider-models", name],
    queryFn: () => api.providerModels(name),
    enabled: !!name && (!profile?.bundled || profile.bundled === "ready"),
    staleTime: profile?.bundled ? 0 : 5 * 60 * 1000,
    retry: false,
  });
}
