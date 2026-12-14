import { expect, test } from "bun:test";
import { answer, renderPage, useMountHarness, WIRE, type } from "./mount-harness";
import { eventually } from "./wait";

useMountHarness();

test("the selected dog owns New chat and History, and the rail opens the right history", async () => {
  const status = WIRE["/status"] as { agents: object[] };
  const agents = ["luna", "milo"].map((id) => ({ ...status.agents[0], id, displayName: id.toUpperCase() }));
  answer({ "/status": { status: 200, body: { ...status, agents, orchestrator: "luna" } } });
  await renderPage("/", async (host) => {
    const pick = () => host.querySelector<HTMLButtonElement>('main [data-pick-dog="milo"]');
    await eventually(() => !!pick(), 3000, "pack");
    expect(host.querySelector("main [data-start-chat]")?.getAttribute("href")).toContain("agent=luna");
    const select = host.querySelector<HTMLSelectElement>('select[aria-label="Switch featured agent"]')!;
    select.value = "milo";
    select.dispatchEvent(new host.ownerDocument.defaultView!.Event("change", { bubbles: true }));
    await eventually(() => pick()?.getAttribute("aria-pressed") === "true", 2000, "desktop selection");
    host.querySelector<HTMLButtonElement>('main [data-pick-dog="luna"]')!.click();
    await eventually(() => select.value === "luna", 2000, "mobile selection");
    pick()!.click();
    await eventually(() => pick()?.getAttribute("aria-pressed") === "true", 2000, "Milo");
    expect(host.querySelector("main [data-start-chat]")?.getAttribute("href")).toBe("/dashboard/chat?agent=milo");
    for (const selector of ["main [data-agent-history]", 'nav [data-pack-chat="milo"]']) {
      const href = host.querySelector(selector)?.getAttribute("href");
      expect(href).toContain("agent=milo");
      expect(href).toContain("history=true");
    }
  });
});

test("a separate gateway uses its own address and key field", async () => {
  await renderPage("/models", async (host) => {
    await eventually(() => !!host.querySelector("[data-connect-gateway]"), 3000, "connect gateway");
    host.querySelector<HTMLButtonElement>("[data-connect-gateway]")!.click();
    await eventually(() => !!host.querySelector("main form"), 3000, "gateway form");
    const field = () => host.querySelector<HTMLInputElement>("main form [data-endpoint]")!;
    expect(field().value).toBe("");
    const key = host.querySelector<HTMLInputElement>('main form input[type="password"]')!;
    const submit = host.querySelector<HTMLButtonElement>('main form button[type="submit"]')!;
    type(field(), "https://gateway.example");
    type(key, "dummy");
    await eventually(() => submit.disabled, 2000, "incomplete endpoint");
    type(field(), "https://other.example/openai/v1");
    await eventually(() => !key.value, 2000, "forget key on address change");
    type(field(), "https://gateway.example/openai/v1");
    const kind = host.querySelector<HTMLSelectElement>("main form select")!;
    kind.value = "anthropic";
    kind.dispatchEvent(new host.ownerDocument.defaultView!.Event("change", { bubbles: true }));
    await eventually(() => field().value === "https://gateway.example/anthropic/v1", 2000, "protocol change");
    expect(host.querySelector<HTMLInputElement>('main form input[type="password"]')?.value).toBe("");
    expect(host.querySelector("main form")?.textContent).toContain("Nougate key");
  });
});

test("the team panel finds an agent by role and keeps a personal pin and separate history link", async () => {
  const status = WIRE["/status"] as { agents: object[] };
  const agents = ["piper", "milo"].map((id, index) => ({ ...status.agents[0], id, displayName: id.toUpperCase(), headline: index ? "Designer" : "Editor" }));
  answer({ "/status": { status: 200, body: { ...status, agents, orchestrator: "piper" } } });
  await renderPage("/", async (host) => {
    const find = () => host.querySelector<HTMLInputElement>("[data-team-search]");
    await eventually(() => !!find(), 3000, "team search");
    type(find()!, "design");
    await eventually(() => !host.querySelector('[data-pack-chat="piper"]'), 2500, "only the designer");
    expect(host.querySelector('[data-pack-new="milo"]')?.getAttribute("href")).toMatch(/agent=milo/);
    expect(host.querySelector('[data-pack-new="milo"]')?.getAttribute("href")).not.toContain("history");
    host.querySelector<HTMLButtonElement>('[data-pack-pin="milo"]')!.click();
    await eventually(() => !!host.querySelector('[data-pack-pin="milo"][aria-pressed="true"]'), 2000, "pinned");
    type(find()!, "");
    await eventually(() => host.querySelectorAll("[data-pack-chat]").length === 2, 2000, "both agents");
    expect(host.querySelector("[data-pack-chat]")?.getAttribute("data-pack-chat")).toBe("milo");
  });
});
