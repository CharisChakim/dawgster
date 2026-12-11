import { expect, test } from "bun:test";
import { renderPage, useMountHarness } from "./mount-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();

test("Workflows lists step-based jobs and opens an approval template as a manual draft", async () => {
  await renderPage("/workflows", async (host, app) => {
    await eventually(() => host.querySelector('main [aria-label="Workflow templates"]') !== null, 3_000, "workflow templates");
    expect(host.querySelector('[data-automation="cron_3"]')).toBeNull();
    expect(host.querySelector('[data-automation="cron_1"] a[href$="from=workflows"]')).not.toBeNull();
    host.querySelector<HTMLAnchorElement>('main a[href$="template=review"]')!.click();
    await eventually(() => host.querySelector<HTMLInputElement>('input[aria-label="Name"]')?.value === "Review and approve", 3_000, "seeded draft");
    expect(app.location()).toBe("/automations/new");
    expect(host.textContent).toContain("when you press Run now");
    expect(host.textContent).toContain("Prepare a brief");
    expect(host.textContent).toContain("Finalize the brief");
    expect(host.querySelector('main a[href$="/workflows"]')?.textContent).toContain("Workflows");
    const active = [...host.querySelectorAll('nav[aria-label="Menu"] a[aria-current="page"]')];
    expect(active.map((link) => link.getAttribute("href"))).toEqual(["/dashboard/workflows"]);
  });
});

test("Schedule opens on scheduled items and prefills the selected start kind for new jobs", async () => {
  await renderPage("/schedule", async (host, app) => {
    await eventually(() => host.querySelector('[data-automation="cron_3"]') !== null, 3_000, "schedule");
    expect(app.search()).toEqual({ start: "scheduled" });
    expect(host.querySelector('[data-automation="cron_4"]')).toBeNull();
    expect(host.querySelector('[data-automation="cron_3"] time[datetime][title]')).not.toBeNull();
    expect(host.querySelector('main a[href$="/automations/new?start=scheduled"]')).not.toBeNull();
  });
  await renderPage("/automations?start=webhook", async (host) => {
    await eventually(() => host.querySelector('[data-automation="cron_4"]') !== null, 3_000, "webhooks");
    expect(host.querySelector('main a[href$="/automations/new?start=webhook"]')).not.toBeNull();
  });
});
