import { Package, Terminal } from "lucide-react";
import type { UpdateInstall } from "@nouride/wire";
import { editionLabel } from "@/commons/hooks/use-update";

export function LocalBuildCard({ install }: { install: UpdateInstall }) {
  const version = install.version.startsWith("v") ? install.version : `v${install.version}`;

  return (
    <section
      aria-labelledby="running-version"
      className="card card-border overflow-hidden border-base-content/10 bg-base-100 shadow-soft motion-safe:animate-enter"
    >
      <div className="card-body gap-5 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:p-6">
        <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/15 text-base-content sm:size-13">
            <Package size={22} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="running-version" className="text-xs font-semibold text-base-content/70">Running version</h2>
            <p className="mt-1 break-words text-xl font-bold tracking-tight sm:text-2xl">
              Dawgster <span className="font-mono text-base font-semibold text-base-content/75 sm:text-lg">{version}</span>
            </p>
            <p className="mt-1.5 text-xs text-base-content/65">
              {install.compiled ? editionLabel(install.edition) : "Source build"} · {install.platform}/{install.arch}
            </p>
          </div>
        </div>
        <div className="flex max-w-72 items-start gap-2.5 border-t border-base-content/10 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <Terminal size={17} className="mt-0.5 shrink-0 text-base-content/65" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold">No release channel configured</p>
            <p className="mt-1 text-sm leading-relaxed text-base-content/70">The host operator updates this build.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
