import { ChevronDown, PawPrint } from "lucide-react";
import { Highlights, latest, previous } from "@/commons/components/releases/Highlights";
import { PREVIOUS } from "./previous";

export function Changelog() {
  return (
    <section id="changelog" tabIndex={-1} aria-labelledby="changelog-heading" className="scroll-mt-4 space-y-3 focus:outline-none">
      <h2 id="changelog-heading" className="text-xl font-bold tracking-tight">Changelog</h2>
      <article className="rounded-[22px] border border-base-content/10 bg-base-100 p-5 shadow-soft sm:p-6">
        <header className="mb-5 flex flex-wrap items-center gap-3 border-b border-base-content/10 pb-4">
          <PawPrint size={22} className="text-primary" aria-hidden="true" />
          <h3 className="font-bold">Dawgster 0.8.64</h3>
          <time dateTime={latest} className="text-sm text-base-content/70 sm:ml-auto">December 14, 2026</time>
        </header>
        <Highlights />
        <section className="mt-5 border-t border-base-content/10 pt-4">
          <h4 className="text-sm font-bold">Folders and Vault</h4>
          <ul className="mt-2 max-w-2xl list-disc space-y-2 pl-5 text-sm leading-relaxed text-base-content/75">
            <li>Open an agent’s Workspace to give it a project folder. Choose whether it can read or also change files. You can take access away there too.</li>
            <li>When an agent needs another folder, an admin can review the request in chat before granting access.</li>
            <li>When sharing a key, choose which programs can use it. Vault blocks unrestricted access unless agents have separate accounts and the key is stored separately.</li>
          </ul>
        </section>
      </article>
      <details className="group rounded-[22px] border border-base-content/10 bg-base-100 shadow-soft">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-5 sm:p-6">
          <ChevronDown size={18} className="group-open:rotate-180" aria-hidden="true" />
          <span className="font-semibold">Development preview · 0.8.63</span>
          <time dateTime={previous} className="text-sm text-base-content/70 sm:ml-auto">December 11, 2026</time>
        </summary>
        <ul className="divide-y divide-base-content/10 px-5 sm:px-6">
          {PREVIOUS.map(({ icon: Icon, title, detail }) => (
            <li key={title} className="flex items-start gap-3 py-4">
              <Icon size={17} className="mt-0.5 shrink-0 text-secondary" aria-hidden="true" />
              <div>
                <h4 className="text-sm font-semibold">{title}</h4>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-base-content/75">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
