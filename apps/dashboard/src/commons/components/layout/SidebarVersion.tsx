import { useUpdate } from "@/commons/hooks/use-update";

export function SidebarVersion() {
  const status = useUpdate();
  const version = status.data?.install?.version;
  if (!version) return null;

  return <p className="font-mono text-[11px] tracking-wide text-base-content/65">v{version}</p>;
}
