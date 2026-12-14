import { expect, test } from "bun:test";
import { DAWGSTER_LOOK, eyeFrameAt, type Pose } from "@/commons/cat/character";
import { paintDog, paintEyes } from "@/commons/cat/dog-art";
import { lookOf, type Look } from "@/commons/cat/look";
import { drawEars } from "@/commons/cat/dog-ears";
import { COATS } from "@/commons/cat/dog-paint";
import { LOOK_PARTS } from "@/commons/lib/api.look";
import { layoutOffice } from "@/commons/office/lib/layout";
import { OfficeScene } from "@/commons/office/lib/scene";
import { dom, renderPage, useMountHarness } from "./mount-harness.ts";
import { eventually } from "./wait.ts";

useMountHarness();

function drawing(draw: (ctx: CanvasRenderingContext2D) => void): unknown[] {
  const calls: unknown[] = [];
  const context = new Proxy({}, {
    get: (_target, name) => (...args: unknown[]) => calls.push([name, ...args]),
    set: (_target, name, value) => { calls.push([name, value]); return true; },
  }) as CanvasRenderingContext2D;
  draw(context);
  return calls;
}

test("both ears mirror the same shape unless the agent explicitly wears a mixed pair", () => {
  function pair(look: Look) {
    const calls = drawing((ctx) => drawEars(ctx, look, COATS[look.fur]));
    const middle = calls.findIndex((call, i) => i > 0 && (call as unknown[])[0] === "save");
    expect(calls[2]).toEqual(["scale", 1, 1]);
    expect(calls[middle + 2]).toEqual(["scale", -1, 1]);
    return [calls.slice(3, middle), calls.slice(middle + 3)];
  }
  for (const pattern of LOOK_PARTS.pattern.values) {
    const [left, right] = pair(lookOf("scout", { pattern }));
    expect(left).toEqual(right);
    for (const ears of ["folded", "floppy", "upright"] as const) {
      const [first, second] = pair(lookOf("scout", { ears, pattern }));
      expect(first).toEqual(second);
      expect(first).toEqual(pair(lookOf("scout", { ears, pattern: "plain" }))[0]);
    }
  }
  const [left, right] = pair(lookOf("scout", { ears: "mixed" }));
  expect(left).toEqual(pair(lookOf("scout", { ears: "folded" }))[0]);
  expect(right).toEqual(pair(lookOf("scout", { ears: "floppy" }))[1]);
  expect(left).not.toEqual(right);
});

test("all saved Look options alter the shared artwork", () => {
  const look = { ...DAWGSTER_LOOK, accessory: "none" } satisfies Look;
  for (const part of Object.keys(LOOK_PARTS) as (keyof Look)[]) {
    const variants = LOOK_PARTS[part].values.map((value) => JSON.stringify(drawing((ctx) => {
      const variant = { ...look, [part]: value };
      paintDog(ctx, variant, "stand");
      paintEyes(ctx, variant, "center");
    })));
    expect(new Set(variants).size).toBe(variants.length);
  }
  const poses: Pose[] = ["stand", "step", "sit", "wave", "sleep"];
  expect(new Set(poses.map((pose) => JSON.stringify(drawing((ctx) => paintDog(ctx, look, pose))))).size).toBe(poses.length);
});

test("the Office can reuse discrete eye frames for blinking and looking both ways", () => {
  const times = [0, 800, 1_600, 4_300];
  const frames = times.map((time) => eyeFrameAt(time, 0));
  expect(frames).toEqual(["closed", "center", "left", "right"]);
  expect(eyeFrameAt(0, 800)).toBe("center");
  expect(new Set(frames.map((gaze) => JSON.stringify(drawing((ctx) => paintEyes(ctx, DAWGSTER_LOOK, gaze))))).size).toBe(4);
  expect(drawing((ctx) => paintEyes(ctx, { ...DAWGSTER_LOOK, accessory: "sunglasses" }, "center"))).toEqual([]);
});

test("the Office redraws a changed expression and skips identical or reduced-motion frames", () => {
  const canvas = dom.document.createElement("canvas") as unknown as HTMLCanvasElement;
  const scene = new OfficeScene(canvas);
  const agents = [{ id: "a", status: "idle", unavailable: false, look: DAWGSTER_LOOK }] as const;
  scene.update(layoutOffice(agents), [...agents], 0, false);
  expect(scene.draw(0, "dark", true, 12, 0)).toBe(true);
  expect(scene.draw(40, "dark", true, 12, 0)).toBe(false);
  expect(scene.draw(1_050, "dark", true, 12, 0)).toBe(true);
  expect(scene.draw(1_080, "dark", false, 12, 0)).toBe(true);
  expect(scene.draw(8_000, "dark", false, 12, 0)).toBe(false);
});

test("the chat animates only the active agent, and uses the same artwork as the brand", async () => {
  await renderPage("/chat?agent=nouva", async (host) => {
    await eventually(() => host.querySelector("[data-dog-eyes]") !== null, 8_000, "the active agent's eye layer");
    expect(host.querySelector('[data-mascot-pose="head"] [data-dog-portrait] canvas')).not.toBeNull();
    expect(host.querySelector("header [data-agent-link=face] [data-dog-eyes]")).not.toBeNull();
    expect(host.querySelectorAll("[data-dog-eyes]").length).toBeLessThanOrEqual(2);
    expect(host.querySelectorAll("[data-dog-portrait]").length).toBeGreaterThan(host.querySelectorAll("[data-dog-eyes]").length);
  });
}, 15_000);
