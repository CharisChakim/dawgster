import { SquareTerminal } from "lucide-react";
import type { CliAccountsView } from "@nouride/wire";

const MARKS = {
  asterisk: { name: "claude", url: new URL("./marks/claude-color.svg", import.meta.url).href, color: true },
  command: { name: "openai", url: new URL("./marks/openai.svg", import.meta.url).href, color: false },
  sparkle: { name: "antigravity", url: new URL("./marks/antigravity-color.svg", import.meta.url).href, color: true },
  orbit: { name: "grok", url: new URL("./marks/grok.svg", import.meta.url).href, color: false },
};

export function ProviderMark({ mark, size }: { mark: CliAccountsView["mark"]; size: number }) {
  const logo = mark && MARKS[mark];
  if (!logo) return <SquareTerminal size={size} className="shrink-0" strokeWidth={1.75} aria-hidden="true" />;
  if (logo.color) {
    return <img src={logo.url} alt="" width={size} height={size} className="block shrink-0" data-provider-mark={logo.name} />;
  }
  return (
    <span
      aria-hidden="true"
      className="block shrink-0 bg-base-content"
      data-provider-mark={logo.name}
      style={{ width: size, height: size, mask: `url("${logo.url}") center / contain no-repeat` }}
    />
  );
}
