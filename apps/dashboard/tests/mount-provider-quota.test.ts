import { afterEach, describe, expect, test } from "bun:test";
import type { CliAccountUse, CliAccountsView } from "@nouride/wire";
import { answer, dom, renderPage, useMountHarness } from "./mount-harness.ts";
import { AT_REST, recordRequests } from "./floating-chat-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();

const ok = (body: unknown) => ({ status: 200, body });
const now = Date.now();
const reset = now + 60 * 60_000;
const codex = {
  id: "codex", name: "Codex", maker: "OpenAI", installed: true, install: "",
  shared: true, canLogin: true, reportsQuota: true, mark: "command",
  accounts: [
    { name: "team", signedIn: true, agents: [{ id: "bima", name: "Bima", signedIn: true }, { id: "mira", name: "Mira", signedIn: true }] },
    { name: "signed-out", signedIn: false, agents: [] },
  ],
} satisfies CliAccountsView;
const cursor = {
  id: "cursor", name: "Cursor", installed: true, install: "", shared: false, canLogin: true,
  accounts: [{
    name: "default", signedIn: false,
    agents: [{ id: "bima", name: "Bima", signedIn: true }, { id: "mira", name: "Mira", signedIn: false }, { id: "sari", name: "Sari", signedIn: true }],
  }],
} satisfies CliAccountsView;

const useOf = (usedPercent: number, resetsAt: number | null = reset) => ({
  limits: [{ id: "short", label: "5-hour", windows: [{ usedPercent, minutes: 300, resetsAt }] }],
});

const CLIS = [codex, cursor, { ...codex, id: "custom", name: "Custom CLI", reportsQuota: false }, { ...codex, id: "missing-cli", installed: false }];

const VIEW = {
  ...AT_REST,
  "/cli-accounts": ok({ clis: CLIS }),
  "/cli-accounts/codex/team/use": ok({
    use: { limits: [{ id: "main", label: "Plan", windows: [
      { usedPercent: 66, minutes: 300, resetsAt: reset },
      { usedPercent: 17, minutes: 10_080, resetsAt: reset + 6 * 24 * 60 * 60_000 },
    ] }] }, at: now,
  } satisfies CliAccountUse),
  "/cli-accounts/cursor/default/use": ok({
    at: null, use: null,
    agents: [
      { id: "bima", use: useOf(99.2), at: now, said: true },
      { id: "mira", use: useOf(33), at: now, said: true },
      { id: "sari", use: null, at: null, said: false },
    ],
  } satisfies CliAccountUse),
};

const card = (host: HTMLElement, label: string) => host.querySelector<HTMLElement>(`article[aria-label="${label}"]`);
const bar = (host: HTMLElement | null) => host?.querySelector<HTMLElement>('[role="progressbar"]');

describe("quota shortcuts in the workspace", () => {
  afterEach(() => dom.happyDOM.setViewport({ width: 1024, height: 768 }));

  for (const [place, width] of [["chat rail", 1440], ["phone header", 390]] as const) {
    test(`shows all three reported accounts immediately in the ${place}`, async () => {
      dom.happyDOM.setViewport({ width, height: 900 });
      answer({
        ...VIEW,
        "/cli-accounts": ok({ clis: [
          ...CLIS,
          { ...codex, id: "claude-code", name: "Claude Code", mark: "asterisk" },
        ] }),
        "/cli-accounts/claude-code/team/use": ok({ use: useOf(17), at: now } satisfies CliAccountUse),
      });
      await renderPage("/chat", async (host) => {
        const shortcuts = () => host.querySelector(place === "phone header"
          ? 'header section[aria-label="Provider quota"]'
          : 'section[aria-label="Provider quota"]');
        const links = () => [...(shortcuts()?.querySelectorAll("a") ?? [])];
        await eventually(() => links().length === 3 && links().every((link) => Boolean(link.hash)), 3_000, "all three quota shortcuts");
        expect(links().map((link) => link.getAttribute("aria-label"))).toEqual([
          "Codex · team · 34% left · 5 hours, 83% left · weekly",
          "Cursor · Bima · <1% left · 5 hours",
          "Claude Code · team · 83% left · 5 hours",
        ]);
        const target = "quota-11-claude-code-4-team";
        links()[0]!.click();
        const preview = () => document.querySelector('[data-quota-preview]');
        await eventually(() => !!preview(), 2000, "provider preview");
        expect(preview()!.querySelectorAll('[role="progressbar"]').length).toBe(2);
        expect(preview()!.textContent).toContain("34% left");
        expect(preview()!.textContent).toContain("83% left");
        expect(preview()!.textContent).toContain("Resets");
        preview()!.querySelector<HTMLButtonElement>('[aria-label="Close quota"]')!.click();
        await eventually(() => !preview(), 2000, "close quota");
        links()[2]!.click();
        await eventually(() => !!preview(), 2000, "another account");
        preview()!.querySelector<HTMLAnchorElement>('[data-quota-open]')!.click();
        await eventually(() => document.activeElement?.id === target, 3_000, "the third account's quota card");
      });
    });
  }
});

describe("the Provider quota tab", () => {
  test("reports remaining quota by signed-in account, with no duplicated or borrowed readings", async () => {
    answer(VIEW);
    const requests = recordRequests();
    try {
      await renderPage("/models?tab=quota", async (host, app) => {
        await eventually(() => Boolean(bar(card(host, "Codex · team"))) && card(host, "Cursor · Sari")?.textContent?.includes("No quota reading") === true, 3_000, "the quota rows");
        const shared = card(host, "Codex · team")!;
        expect(app.search()).toEqual({ tab: "quota" });
        expect(bar(shared)?.getAttribute("aria-valuetext")).toBe("34% left");
        expect(shared.textContent).toContain("Checked with the provider");
        expect(shared.querySelector("time")?.getAttribute("datetime")).toBe(new Date(reset).toISOString());
        expect(bar(card(host, "Cursor · Bima"))?.getAttribute("aria-valuetext")).toBe("<1% left");
        expect(card(host, "Cursor · Bima")?.textContent).toContain("Reported during a turn");
        expect(card(host, "Cursor · Mira")).toBeNull();
        expect(card(host, "Codex · Bima")).toBeNull();
        expect(card(host, "Custom CLI · team")?.textContent).toContain("Not reported");
        expect(host.querySelector('a[aria-label^="Custom CLI ·"]')).toBeNull();
      });
      expect(requests.paths.filter((path) => path.endsWith("/use")).sort()).toEqual([
        "/cli-accounts/codex/team/use", "/cli-accounts/cursor/default/use",
      ]);
    } finally {
      requests.restore();
    }
  });

  test("keeps expired windows out of percentages and distinguishes a failed read", async () => {
    answer({
      ...VIEW,
      "/cli-accounts/codex/team/use": ok({ use: useOf(100, now - 60_000), at: now - 3 * 60_000 }),
      "/cli-accounts/cursor/default/use": ok({ at: null, use: null, agents: [{ id: "bima", use: null, at: null, readFailed: true }] } satisfies CliAccountUse),
    });
    await renderPage("/models?tab=quota", async (host) => {
      await eventually(() => host.textContent?.includes("Try refreshing.") === true && host.textContent.includes("Awaiting refresh"), 3_000, "the failure and stale states");
      expect(bar(card(host, "Codex · team"))).toBeNull();
      expect(card(host, "Codex · team")?.textContent).not.toContain("0% left");
      expect(card(host, "Cursor · Bima")?.textContent).toContain("Couldn’t read");
      expect(host.querySelector('a[aria-label^="Cursor · Bima"] circle[stroke-dasharray="2 2.5"]')).not.toBeNull();
    });
  });

  test("refresh reads the connected account again and updates its remaining quota", async () => {
    answer(VIEW);
    await renderPage("/models?tab=quota", async (host) => {
      await eventually(() => bar(card(host, "Codex · team"))?.getAttribute("aria-valuetext") === "34% left", 3_000, "the initial reading");
      answer({ ...VIEW, "/cli-accounts/codex/team/use?fresh=1": ok({ use: useOf(75), at: now + 30_000 }) });
      const refresh = [...host.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Refresh")!;
      refresh.click();
      await eventually(() => bar(card(host, "Codex · team"))?.getAttribute("aria-valuetext") === "25% left", 3_000, "the refreshed reading");
    });
  });

  test("focuses a bookmarked account and follows another quota ring on the same tab", async () => {
    answer(VIEW);
    const target = "quota-6-cursor-7-default-4-bima";
    await renderPage(`/models?tab=quota#${target}`, async (host, app) => {
      await eventually(() => document.activeElement?.id === target, 3_000, "the bookmarked card");
      expect(app.search()).toEqual({ tab: "quota" });
      expect(document.activeElement).toBe(card(host, "Cursor · Bima"));
      const shared = "quota-5-codex-4-team";
      const ring = host.querySelector<HTMLAnchorElement>(`a[href$="#${shared}"]`)!;
      expect(ring.getAttribute("aria-label")).toContain("34% left");
      expect([...ring.querySelectorAll("circle[pathLength]")].map((arc) => arc.getAttribute("stroke-dashoffset"))).toEqual(["66", "17"]);
      expect(ring.querySelector('[data-provider-mark="openai"]')).not.toBeNull();
      ring.click();
      await eventually(() => document.activeElement?.id === shared, 3_000, "the newly addressed account");
      expect(app.search()).toEqual({ tab: "quota" });
      expect(document.activeElement).toBe(card(host, "Codex · team"));
    });
  });

  test("keeps an empty list honest and opens the account manager without reloading Models", async () => {
    answer({
      ...AT_REST,
      "/cli-accounts": ok({ clis: [] }),
      "/status": ok({ agents: [{ id: "agent", displayName: "Agent", enabled: true, provider: "Local models" }] }),
      "/providers": ok({ providers: ["Local models", "Unused models"].map((name) => ({
        name, kind: "openai", baseUrl: "https://models.example.test", apiKeySecret: "", hasCredential: false, builtIn: false, headers: {},
      })) }),
    });
    await renderPage("/models?tab=quota", async (host, app) => {
      await eventually(() => host.textContent?.includes("Local models") === true && host.textContent.includes("No subscriptions connected"), 3_000, "the empty view");
      expect(host.textContent).toContain("Not reported");
      expect(host.textContent).not.toContain("Unused models");
      expect(host.querySelector("[data-floating-chat-button]")).toBeNull();
      expect(host.querySelector('[role="progressbar"]')).toBeNull();
      const manage = [...host.querySelectorAll("a")].find((link) => link.textContent?.includes("Open Coding CLIs"))!;
      manage.click();
      await eventually(() => app.search().tab === "clis" && host.textContent?.includes("No coding CLIs") === true, 3_000, "account manager");
      expect(host.textContent).not.toContain("No subscriptions connected");
    });
  });
});
