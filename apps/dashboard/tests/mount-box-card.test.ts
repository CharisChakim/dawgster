import { describe, expect, test } from "bun:test";
import { answer, renderPage, RESPONSES, useMountHarness } from "./mount-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();

const UPDATE = RESPONSES["/update"] as { check: object } & Record<string, unknown>;
const card = (host: HTMLElement) => [...host.querySelectorAll<HTMLAnchorElement>("a")].find((link) => link.textContent?.startsWith("Dawgster server"));
const updates = (host: HTMLElement) => host.querySelector<HTMLAnchorElement>('header[aria-label="Workspace toolbar"] a[href="/dashboard/update"]');
const current = { ...UPDATE, check: { ...UPDATE.check, latest: "0.7.9", newer: false } };

describe("runtime and updates shortcuts", () => {
  test("an update changes the toolbar action without redirecting the runtime link", async () => {
    answer({});
    await renderPage("/", async (host, app) => {
      await eventually(() => updates(host)?.textContent === "Update available", 3_000, "the update action");
      expect(card(host)?.getAttribute("href")).toBe("/dashboard/system");
      updates(host)!.click();
      await eventually(() => app.location() === "/update", 3_000, "the Update page");
    });
  });

  test("a current version leaves a permanent shortcut to the changelog", async () => {
    answer({ "/update": { status: 200, body: current } });
    await renderPage("/", async (host) => {
      await eventually(() => card(host)?.textContent?.includes("Online") === true, 3_000, "the runtime card");
      expect(updates(host)?.textContent).toBe("What's new");
      expect(card(host)?.getAttribute("href")).toBe("/dashboard/system");
    });
  });

  test("a failed check keeps the changelog reachable", async () => {
    answer({ "/update": { status: 503, body: { error: "unreachable" } } });
    await renderPage("/", async (host) => {
      await eventually(() => card(host) !== undefined, 3_000, "the runtime card");
      expect(updates(host)?.textContent).toBe("What's new");
    });
  });

  test("a runtime warning links to Home, where the warning is explained", async () => {
    const health = RESPONSES["/health"] as Record<string, unknown>;
    answer({ "/update": { status: 200, body: current }, "/health": { status: 200, body: { ...health, issues: ["whatsapp:shop: dead"] } } });
    await renderPage("/update", async (host, app) => {
      await eventually(() => card(host)?.textContent?.includes("1 to review") === true, 3_000, "the runtime warning");
      expect(card(host)?.getAttribute("href")).toBe("/dashboard/");
      card(host)!.click();
      await eventually(() => app.location() === "/", 3_000, "Home");
      await eventually(() => (host.textContent ?? "").includes("The whatsapp:shop connection stopped"), 3_000, "the connection warning");
    });
  });
});
