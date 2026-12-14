import { expect, test } from "bun:test";
import { answer, dom, renderPage, type, useMountHarness, WIRE } from "./mount-harness";
import { eventually } from "./wait";

useMountHarness();
const local = { status: 200, body: { supported: false, install: { version: "0.8.64", platform: "linux", arch: "x64", compiled: false } } };
const dialog = () => dom.document.querySelector("dialog[open]");

test("What's new opens over the current page, then links to the complete history", async () => {
  answer({ "/update": local });
  await renderPage("/", async (host, app) => {
    await eventually(() => !!host.querySelector("[data-range]"), 3000, "home illustration");
    const trigger = host.querySelector<HTMLAnchorElement>('header a[href="/dashboard/update"]')!;
    trigger.click();
    await eventually(() => !!dialog(), 3000, "release notes");
    expect(app.location()).toBe("/");
    expect(dialog()!.textContent).toContain("Added");
    expect(dialog()!.textContent).toContain("Changed");
    expect(dialog()!.textContent).toContain("Fixed");
    dialog()!.querySelector("a")!.click();
    await eventually(() => app.location() === "/update" && !dialog(), 3000, "update history");
    await eventually(() => host.textContent?.includes("Development preview") === true, 3000, "older notes");
    expect(host.textContent).toContain("No release channel configured");
  });
});

test("a returning reader gets one summary on upgrade and can reopen it later", async () => {
  const actor = (WIRE["/auth/me"] as {actor:string}).actor;
  dom.localStorage.setItem("dawgster-notes:" + actor, JSON.stringify("2026-12-11"));
  answer({ "/update": local });
  await renderPage("/", async () => {
    await eventually(() => !!dialog(), 3000, "new since the last visit");
    expect(dialog()!.textContent).toContain("0.8.63");
    (dialog()!.querySelector("footer button") as unknown as HTMLButtonElement).click();
    await eventually(() => !dialog(), 3000, "dismissed");
  });
  await renderPage("/", async (host) => {
    await eventually(() => !!host.querySelector("[data-range]"), 3000, "home");
    expect(dialog()).toBeNull();
  });
});

test("find pages by purpose, open the result and leave the menu behind", async () => {
  answer({ "/update": local });
  await renderPage("/", async (host, app) => {
    await eventually(() => !!host.querySelector("[data-find]"), 3000, "find");
    host.querySelector<HTMLButtonElement>("[data-find]")!.click();
    await eventually(() => !!dialog()?.querySelector("input"), 3000, "search");
    const input = dialog()!.querySelector("input")!;
    for (const [query, path] of [["what's new", "update"], ["missions", "missions"], ["jobs", "jobs"], ["settings", "settings"]] as const) {
      type(input as unknown as HTMLInputElement, query);
      await eventually(() => !!dialog()?.querySelector('a[href="/dashboard/' + path + '"]'), 3000, query);
    }
    type(input as unknown as HTMLInputElement, "passwords");
    await eventually(() => dialog()?.querySelector("a")?.textContent?.includes("Vault") === true, 3000, "vault");
    dialog()!.querySelector("a")!.click();
    await eventually(() => app.location() === "/secrets" && !dialog(), 3000, "open vault");
  });
});

test("high load shows the server gauge with actual readings, separate from the provider quota", async () => {
  answer({ "/update": local, "/system": { status: 200, body: { hostCpuPercent: 94, memory: { usedBytes: 3, totalBytes: 4 } } } });
  await renderPage("/", async (host) => {
    await eventually(() => !!host.querySelector('a[aria-label="Host CPU 94% · RAM 75%"]'), 3000, "server load");
    expect(host.querySelector('a[aria-label="Host CPU 94% · RAM 75%"]')?.getAttribute("href")).toBe("/dashboard/system");
    expect(host.querySelector('header [data-floating-chat-button]')).not.toBeNull();
  });
});

test("download progress is visible in the toolbar and opens the update page directly", async () => {
  answer({ "/update": { status: 200, body: { supported: true, install: { compiled: true }, check: { newer: true, latest: "next" }, download: { status: "downloading", tag: "next", received: 2, total: 5 } } } });
  await renderPage("/", async (host) => {
    await eventually(() => !!host.querySelector('header a[title="Downloading update · 40%"]'), 3000, "download progress");
  });
});

test("a pinned page on Home opens the latest report with its conversation and can be unpinned", async () => {
  const page = "/artifacts/nouva/artifacts/report/index.html";
  answer({ "/artifacts/about": { status: 200, body: { ok: true, title: "Studio report", sha256: "abc" } } });
  await renderPage(page + "?from=ses_1", async (host) => {
    await eventually(() => !!host.querySelector('[aria-label="Pin to Home"]'), 3000, "pin");
    host.querySelector<HTMLButtonElement>('[aria-label="Pin to Home"]')!.click();
    await eventually(() => !!host.querySelector('[aria-label="Unpin from Home"]'), 3000, "pinned");
  });
  await renderPage("/", async (host) => {
    await eventually(() => host.querySelector("[data-pinned-pages] a")?.textContent?.includes("Studio report") === true, 3000, "report");
    const link = host.querySelector("[data-pinned-pages] a")!;
    expect(link.textContent).toContain("Studio report");
    expect(link.getAttribute("href")).toBe("/dashboard" + page + "?from=ses_1");
    host.querySelector<HTMLButtonElement>("[data-pinned-pages] button")!.click();
    await eventually(() => !host.querySelector("[data-pinned-pages]"), 3000, "removed");
  });
});
