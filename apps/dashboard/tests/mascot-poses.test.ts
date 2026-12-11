/** The mascot and state marker remain tied to the meaning of each page. */

import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { answer, renderPage, useMountHarness, WIRE } from "./mount-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();

const SRC = join(import.meta.dir, "..", "src");
const BRAND = join(SRC, "commons/components/brand");
const MASCOT = readFileSync(join(BRAND, "Mascot.tsx"), "utf8");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

const poses = [...MASCOT.matchAll(/^ {2}(\w+): (?:[A-Z]\w*|null),$/gm)].map((row) => row[1]!);
const countMascots = (html: string) => html.split("data-mascot-pose=").length - 1;
const pose = (name: string) => `data-mascot-pose="${name}"`;
const ok = (body: unknown) => ({ status: 200, body });

describe("the table of poses", () => {
  test("keeps every pose", () => {
    expect(poses.length).toBeGreaterThan(30);
  });

  test("holds no pose that no page draws", () => {
    const drawn = sources(SRC)
      .filter((path) => !path.endsWith("brand/Mascot.tsx"))
      .map((path) => readFileSync(path, "utf8"))
      .join("\n");
    // By name in a string: `pose="lost"`, `{ pose: "coffee" }`, a list of poses a page picks from.
    expect(poses.filter((name) => !new RegExp(`"${name}"`).test(drawn))).toEqual([]);
  });
});

describe("the mascot a page draws", () => {
  test("no agents yet: ready to start", async () => {
    answer({ "/status": ok({ ...(WIRE["/status"] as object), agents: [], orchestrator: null }) });
    const html = await renderPage("/agents", async (host) => {
      await eventually(() => host.textContent?.includes("No agents yet") === true, 3_000, "the empty list");
    });
    expect(html).toContain(pose("ready"));
    expect(html).not.toContain(pose("sleeping"));
  });

  test("Automations with no webhooks yet: the sent marker", async () => {
    answer({ "/automations": ok({ automations: [], timezone: "UTC" }) });
    const html = await renderPage("/webhooks", async (host) => {
      await eventually(() => host.textContent?.includes("No webhooks yet") === true, 3_000, "the empty list");
    });
    expect(html).toContain(pose("sent"));
    expect(html).not.toContain(pose("sleeping"));
    expect(countMascots(html.slice(html.indexOf("<main")))).toBe(1);
  });

  test("Connectors: the delivery over an empty list, and beside the title once there is one; never both", async () => {
    answer({ "/mcp/library": ok({ servers: [] }) });
    const empty = await renderPage("/mcp", async (host) => {
      await eventually(() => host.textContent?.includes("No connectors yet") === true, 3_000, "the empty list");
    });
    const emptyMain = empty.slice(empty.indexOf("<main"));
    expect(emptyMain).toContain(pose("delivery"));
    expect(countMascots(emptyMain)).toBe(1);
    expect(emptyMain.slice(emptyMain.indexOf("<header"), emptyMain.indexOf("</header>"))).not.toContain("data-mascot-pose=");

    answer({});
    const listed = await renderPage("/mcp", async (host) => {
      await eventually(() => host.querySelector("header [data-mascot-pose] canvas") !== null, 3_000, "the title's mascot");
    });
    const main = listed.slice(listed.indexOf("<main"));
    expect(main).not.toContain("No connectors yet");
    expect(countMascots(main)).toBe(1);
    expect(main.slice(main.indexOf("<header"), main.indexOf("</header>"))).toContain(pose("delivery"));
  });

  test("Secrets with secrets in it: the shield beside the title, hidden on a phone", async () => {
    const html = await renderPage("/secrets", async (host) => {
      await eventually(() => host.querySelector("header [data-mascot-pose] canvas") !== null, 3_000, "the title's mascot");
    });
    const header = html.slice(html.indexOf("<header", html.indexOf("<main")));
    expect(header.slice(0, header.indexOf("</header>"))).toMatch(/<span[^>]*max-sm:hidden[^>]*data-mascot-pose="security"/);
  });

  test("a mission: working, completed and ended markers", async () => {
    const shown = WIRE["/missions/msn_1"] as { mission: Record<string, unknown> };
    const page = async (mission: Record<string, unknown>, until: string) => {
      answer({ "/missions/msn_1": ok({ ...shown, mission: { ...shown.mission, ...mission } }) });
      const html = await renderPage("/missions/msn_1", async (host) => {
        await eventually(() => host.textContent?.includes(until) === true, 3_000, until);
      });
      return html.slice(html.indexOf("<main"));
    };
    const working = await page({}, "Now");
    expect(working).toContain(pose("working"));
    expect(countMascots(working)).toBe(1);

    const done = await page({ status: "done", seen: "done", report: "Sent it." }, "What it handed back.");
    expect(done).toContain(pose("trophy"));
    expect(done).not.toContain(pose("working"));
    expect(countMascots(done)).toBe(1);

    const ended = await page({ status: "failed", seen: "ended", reason: "The model stopped answering." }, "Why it ended");
    expect(ended).toContain(pose("stuck"));
    expect(ended).not.toContain(pose("trophy"));
    expect(countMascots(ended)).toBe(1);
  });
});
