/** Office furniture, saved looks, walking routes and activity. */

import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { lookOf, looksOf } from "@/commons/cat/look";
import * as FURNITURE from "@/commons/office/art/furniture";
import { lettering, sign } from "@/commons/office/art/lettering";
import { layoutOffice, type Point } from "@/commons/office/lib/layout";
import { route } from "@/commons/office/lib/route";
import { paintRooms, SIGN, wallOf } from "@/commons/office/lib/rooms";
import { OfficeScene } from "@/commons/office/lib/scene";
import { borrowedGlobals } from "./borrowed-globals.ts";

test("every furniture pixel map has a fixed row width", () => {
  const maps = Object.entries(FURNITURE).filter((entry): entry is [string, string[]] => Array.isArray(entry[1]));
  expect(maps.length).toBeGreaterThan(0);
  expect(maps.filter(([, rows]) => new Set(rows.map((row) => row.length)).size !== 1).map(([name]) => name)).toEqual([]);
});

describe("each agent's look", () => {
  test("is its own parts, the rest from its id — the same every time, and another id's is another", () => {
    expect(lookOf("nouva")).toEqual(lookOf("nouva"));
    expect(lookOf("nouva", { hat: "beret", fur: "white" })).toMatchObject({ hat: "beret", fur: "white" });
    const ids = ["nouva", "nox", "coder", "mira", "budi", "e2e-a"];
    expect(new Set(ids.map((id) => JSON.stringify(lookOf(id)))).size).toBe(ids.length);
  });

  test("in one office is no twin of another's, where the hash left the colours free", () => {
    const nouva = lookOf("nouva");
    const { outfitColor: _left, ...rest } = nouva;
    // An agent whose own parts are nouva's but for its outfit colour, and whose id's hash gives that colour too: a twin.
    const id = Array.from({ length: 500 }, (_, i) => `twin-${i}`).find((candidate) => lookOf(candidate, rest).outfitColor === nouva.outfitColor)!;
    expect(lookOf(id, rest)).toEqual(nouva);
    const looks = looksOf([{ id: "nouva" }, { id, look: rest }]);
    expect(looks.get(id)).not.toEqual(looks.get("nouva"));
    expect(looks.get(id)).toMatchObject(rest);
  });
});

describe("a colour added after look-v1", () => {
  test("is one a person picks: the hash gives none, so every cat nobody styled looks as it did", () => {
    // Recorded before white was added (0.8.1): each id's colour from the hash, and forty agents' after twins moved on.
    const before: Record<string, string> = {"nouva": "lilac", "nero": "sage", "nestor": "charcoal", "nexa": "blue", "nix": "lilac", "nox": "charcoal", "coder": "charcoal", "codey": "blue", "wren": "blue", "claudy": "blue", "agent-01": "lilac", "helper": "peach", "a": "charcoal", "b": "peach", "c": "lime", "d": "blue"};
    expect(Object.fromEntries(Object.keys(before).map((id) => [id, lookOf(id).outfitColor as string]))).toEqual(before);
    const twins: Record<string, string> = {"agent-0": "blue/grey", "agent-1": "charcoal/ginger", "agent-2": "peach/cream", "agent-3": "lime/ginger", "agent-4": "blue/white", "agent-5": "charcoal/brown", "agent-6": "peach/white", "agent-7": "charcoal/brown", "agent-8": "sage/cream", "agent-9": "lime/brown", "agent-10": "lilac/ginger", "agent-11": "sage/grey", "agent-12": "lime/black", "agent-13": "sage/grey", "agent-14": "lilac/black", "agent-15": "peach/grey", "agent-16": "lime/black", "agent-17": "blue/white", "agent-18": "lilac/brown", "agent-19": "sage/white", "agent-20": "sage/cream", "agent-21": "lime/brown", "agent-22": "sage/white", "agent-23": "lime/brown", "agent-24": "blue/cream", "agent-25": "lilac/brown", "agent-26": "sage/white", "agent-27": "lime/brown", "agent-28": "peach/white", "agent-29": "lilac/brown", "agent-30": "charcoal/brown", "agent-31": "blue/cream", "agent-32": "charcoal/brown", "agent-33": "sage/grey", "agent-34": "lilac/black", "agent-35": "blue/grey", "agent-36": "lime/ginger", "agent-37": "blue/cream", "agent-38": "lilac/ginger", "agent-39": "peach/grey"};
    const many = looksOf(Object.keys(twins).map((id) => ({ id })));
    expect(Object.fromEntries(Object.keys(twins).map((id) => [id, `${many.get(id)!.outfitColor}/${many.get(id)!.fur}`]))).toEqual(twins);
    expect([...many.values()].some((look) => look.outfitColor === "white")).toBe(false);
  });

  test("a saved white outfit is still selected", () => {
    expect(lookOf("nix", { outfitColor: "white" }).outfitColor).toBe("white");
  });
});

describe("headphones, a hat since 0.8.1", () => {
  // Seventy ids' legacy looks, from when headphones were an accessory (0.8.1).
  const before: Record<string, { look: Record<string, string> }> = {"agent-0":{"look":{"fur":"grey","pattern":"plain","outfit":"jacket","outfitColor":"blue","hat":"cap","accessory":"glasses","eyes":"round"}},"agent-1":{"look":{"fur":"ginger","pattern":"tabby","outfit":"tee","outfitColor":"charcoal","hat":"cap","accessory":"scarf","eyes":"sparkly"}},"agent-2":{"look":{"fur":"cream","pattern":"plain","outfit":"hoodie","outfitColor":"peach","hat":"headband","accessory":"headphones","eyes":"sparkly"}},"agent-3":{"look":{"fur":"ginger","pattern":"tabby","outfit":"none","outfitColor":"lime","hat":"cap","accessory":"headphones","eyes":"sleepy"}},"agent-4":{"look":{"fur":"white","pattern":"plain","outfit":"jacket","outfitColor":"blue","hat":"beret","accessory":"none","eyes":"sparkly"}},"agent-5":{"look":{"fur":"brown","pattern":"tabby","outfit":"tee","outfitColor":"charcoal","hat":"headband","accessory":"none","eyes":"round"}},"agent-6":{"look":{"fur":"white","pattern":"plain","outfit":"hoodie","outfitColor":"peach","hat":"beanie","accessory":"none","eyes":"sleepy"}},"agent-7":{"look":{"fur":"brown","pattern":"tabby","outfit":"none","outfitColor":"charcoal","hat":"none","accessory":"glasses","eyes":"sparkly"}},"agent-8":{"look":{"fur":"cream","pattern":"plain","outfit":"jacket","outfitColor":"sage","hat":"cap","accessory":"glasses","eyes":"round"}},"agent-9":{"look":{"fur":"brown","pattern":"tabby","outfit":"tee","outfitColor":"lime","hat":"beret","accessory":"headphones","eyes":"sleepy"}},"agent-10":{"look":{"fur":"ginger","pattern":"tabby","outfit":"none","outfitColor":"lilac","hat":"beanie","accessory":"headphones","eyes":"round"}},"agent-11":{"look":{"fur":"grey","pattern":"plain","outfit":"hoodie","outfitColor":"sage","hat":"beanie","accessory":"headphones","eyes":"sleepy"}},"agent-12":{"look":{"fur":"black","pattern":"tabby","outfit":"tee","outfitColor":"lime","hat":"beanie","accessory":"none","eyes":"sparkly"}},"agent-13":{"look":{"fur":"grey","pattern":"plain","outfit":"jacket","outfitColor":"sage","hat":"beret","accessory":"sunglasses","eyes":"sparkly"}},"agent-14":{"look":{"fur":"black","pattern":"tabby","outfit":"none","outfitColor":"lilac","hat":"cap","accessory":"headphones","eyes":"round"}},"agent-15":{"look":{"fur":"grey","pattern":"plain","outfit":"hoodie","outfitColor":"peach","hat":"beret","accessory":"headphones","eyes":"sleepy"}},"agent-16":{"look":{"fur":"black","pattern":"tabby","outfit":"tee","outfitColor":"lime","hat":"headband","accessory":"glasses","eyes":"sleepy"}},"agent-17":{"look":{"fur":"white","pattern":"plain","outfit":"jacket","outfitColor":"blue","hat":"cap","accessory":"headphones","eyes":"round"}},"agent-18":{"look":{"fur":"brown","pattern":"tabby","outfit":"none","outfitColor":"lilac","hat":"headband","accessory":"scarf","eyes":"sparkly"}},"agent-19":{"look":{"fur":"white","pattern":"plain","outfit":"hoodie","outfitColor":"sage","hat":"headband","accessory":"glasses","eyes":"sleepy"}},"agent-20":{"look":{"fur":"cream","pattern":"plain","outfit":"hoodie","outfitColor":"sage","hat":"beanie","accessory":"sunglasses","eyes":"sparkly"}},"agent-21":{"look":{"fur":"brown","pattern":"tabby","outfit":"none","outfitColor":"lime","hat":"beanie","accessory":"headphones","eyes":"sleepy"}},"agent-22":{"look":{"fur":"white","pattern":"plain","outfit":"jacket","outfitColor":"sage","hat":"beret","accessory":"scarf","eyes":"round"}},"agent-23":{"look":{"fur":"brown","pattern":"tabby","outfit":"tee","outfitColor":"lime","hat":"none","accessory":"headphones","eyes":"sparkly"}},"agent-24":{"look":{"fur":"cream","pattern":"plain","outfit":"hoodie","outfitColor":"blue","hat":"cap","accessory":"headphones","eyes":"round"}},"agent-25":{"look":{"fur":"brown","pattern":"tabby","outfit":"none","outfitColor":"lilac","hat":"cap","accessory":"sunglasses","eyes":"sparkly"}},"agent-26":{"look":{"fur":"white","pattern":"plain","outfit":"jacket","outfitColor":"sage","hat":"none","accessory":"glasses","eyes":"sparkly"}},"agent-27":{"look":{"fur":"brown","pattern":"tabby","outfit":"tee","outfitColor":"lime","hat":"headband","accessory":"scarf","eyes":"sleepy"}},"agent-28":{"look":{"fur":"white","pattern":"plain","outfit":"hoodie","outfitColor":"peach","hat":"beanie","accessory":"glasses","eyes":"sparkly"}},"agent-29":{"look":{"fur":"brown","pattern":"tabby","outfit":"none","outfitColor":"lilac","hat":"beanie","accessory":"scarf","eyes":"round"}},"agent-30":{"look":{"fur":"brown","pattern":"tabby","outfit":"tee","outfitColor":"charcoal","hat":"beret","accessory":"sunglasses","eyes":"round"}},"agent-31":{"look":{"fur":"cream","pattern":"plain","outfit":"jacket","outfitColor":"blue","hat":"beret","accessory":"scarf","eyes":"sparkly"}},"agent-32":{"look":{"fur":"brown","pattern":"tabby","outfit":"none","outfitColor":"charcoal","hat":"headband","accessory":"scarf","eyes":"sparkly"}},"agent-33":{"look":{"fur":"grey","pattern":"plain","outfit":"hoodie","outfitColor":"sage","hat":"headband","accessory":"headphones","eyes":"round"}},"agent-34":{"look":{"fur":"black","pattern":"tabby","outfit":"tee","outfitColor":"lilac","hat":"none","accessory":"scarf","eyes":"sleepy"}},"agent-35":{"look":{"fur":"grey","pattern":"plain","outfit":"jacket","outfitColor":"blue","hat":"none","accessory":"none","eyes":"sparkly"}},"agent-36":{"look":{"fur":"ginger","pattern":"tabby","outfit":"none","outfitColor":"lime","hat":"beret","accessory":"glasses","eyes":"round"}},"agent-37":{"look":{"fur":"cream","pattern":"plain","outfit":"hoodie","outfitColor":"blue","hat":"none","accessory":"headphones","eyes":"sparkly"}},"agent-38":{"look":{"fur":"ginger","pattern":"tabby","outfit":"tee","outfitColor":"lilac","hat":"beret","accessory":"headphones","eyes":"sleepy"}},"agent-39":{"look":{"fur":"grey","pattern":"plain","outfit":"jacket","outfitColor":"peach","hat":"beret","accessory":"scarf","eyes":"sleepy"}},"agent-40":{"look":{"fur":"white","pattern":"plain","outfit":"jacket","outfitColor":"peach","hat":"beret","accessory":"headphones","eyes":"sparkly"}},"agent-41":{"look":{"fur":"brown","pattern":"tabby","outfit":"tee","outfitColor":"charcoal","hat":"beanie","accessory":"headphones","eyes":"round"}},"agent-42":{"look":{"fur":"cream","pattern":"plain","outfit":"hoodie","outfitColor":"peach","hat":"beanie","accessory":"none","eyes":"round"}},"agent-43":{"look":{"fur":"ginger","pattern":"tabby","outfit":"none","outfitColor":"lime","hat":"headband","accessory":"none","eyes":"sleepy"}},"agent-44":{"look":{"fur":"white","pattern":"plain","outfit":"jacket","outfitColor":"blue","hat":"beanie","accessory":"sunglasses","eyes":"sleepy"}},"agent-45":{"look":{"fur":"brown","pattern":"tabby","outfit":"tee","outfitColor":"lime","hat":"beanie","accessory":"glasses","eyes":"round"}},"agent-46":{"look":{"fur":"cream","pattern":"plain","outfit":"hoodie","outfitColor":"blue","hat":"beret","accessory":"glasses","eyes":"sleepy"}},"agent-47":{"look":{"fur":"black","pattern":"tabby","outfit":"none","outfitColor":"lime","hat":"cap","accessory":"sunglasses","eyes":"sparkly"}},"agent-48":{"look":{"fur":"cream","pattern":"plain","outfit":"jacket","outfitColor":"peach","hat":"headband","accessory":"headphones","eyes":"sleepy"}},"agent-49":{"look":{"fur":"ginger","pattern":"tabby","outfit":"tee","outfitColor":"charcoal","hat":"beanie","accessory":"headphones","eyes":"sleepy"}},"agent-50":{"look":{"fur":"ginger","pattern":"tabby","outfit":"none","outfitColor":"lilac","hat":"beret","accessory":"sunglasses","eyes":"sleepy"}},"agent-51":{"look":{"fur":"grey","pattern":"plain","outfit":"hoodie","outfitColor":"blue","hat":"beanie","accessory":"none","eyes":"sparkly"}},"agent-52":{"look":{"fur":"ginger","pattern":"tabby","outfit":"tee","outfitColor":"charcoal","hat":"beanie","accessory":"headphones","eyes":"sleepy"}},"agent-53":{"look":{"fur":"cream","pattern":"plain","outfit":"jacket","outfitColor":"sage","hat":"beanie","accessory":"glasses","eyes":"sparkly"}},"agent-54":{"look":{"fur":"black","pattern":"tabby","outfit":"none","outfitColor":"lilac","hat":"beret","accessory":"sunglasses","eyes":"sleepy"}},"agent-55":{"look":{"fur":"grey","pattern":"plain","outfit":"hoodie","outfitColor":"blue","hat":"headband","accessory":"glasses","eyes":"sparkly"}},"agent-56":{"look":{"fur":"brown","pattern":"tabby","outfit":"tee","outfitColor":"lime","hat":"none","accessory":"headphones","eyes":"sparkly"}},"agent-57":{"look":{"fur":"cream","pattern":"plain","outfit":"jacket","outfitColor":"blue","hat":"none","accessory":"sunglasses","eyes":"sleepy"}},"agent-58":{"look":{"fur":"black","pattern":"tabby","outfit":"none","outfitColor":"lilac","hat":"headband","accessory":"headphones","eyes":"sparkly"}},"agent-59":{"look":{"fur":"white","pattern":"plain","outfit":"hoodie","outfitColor":"blue","hat":"none","accessory":"headphones","eyes":"sleepy"}},"nouva":{"look":{"fur":"brown","pattern":"tabby","outfit":"tee","outfitColor":"lilac","hat":"beanie","accessory":"none","eyes":"round"}},"nero":{"look":{"fur":"white","pattern":"plain","outfit":"hoodie","outfitColor":"sage","hat":"headband","accessory":"headphones","eyes":"sleepy"}},"nestor":{"look":{"fur":"ginger","pattern":"tabby","outfit":"tee","outfitColor":"charcoal","hat":"cap","accessory":"headphones","eyes":"sleepy"}},"nexa":{"look":{"fur":"grey","pattern":"plain","outfit":"hoodie","outfitColor":"blue","hat":"beanie","accessory":"glasses","eyes":"round"}},"nix":{"look":{"fur":"ginger","pattern":"tabby","outfit":"tee","outfitColor":"lilac","hat":"cap","accessory":"headphones","eyes":"sleepy"}},"nox":{"look":{"fur":"black","pattern":"tabby","outfit":"none","outfitColor":"charcoal","hat":"none","accessory":"glasses","eyes":"round"}},"coder":{"look":{"fur":"brown","pattern":"tabby","outfit":"none","outfitColor":"charcoal","hat":"cap","accessory":"glasses","eyes":"sleepy"}},"codey":{"look":{"fur":"white","pattern":"plain","outfit":"jacket","outfitColor":"blue","hat":"cap","accessory":"scarf","eyes":"sleepy"}},"wren":{"look":{"fur":"grey","pattern":"plain","outfit":"hoodie","outfitColor":"blue","hat":"beret","accessory":"scarf","eyes":"sleepy"}},"claudy":{"look":{"fur":"white","pattern":"plain","outfit":"hoodie","outfitColor":"blue","hat":"headband","accessory":"headphones","eyes":"round"}}};

  test("keep all legacy look choices and migrate headphones to the hat slot", () => {
    for (const [id, was] of Object.entries(before)) {
      const now = lookOf(id);
      const { hat, accessory, ...rest } = was.look;
      const { ears, ...originalParts } = now;
      expect(ears).toBe(now.pattern === "tabby" ? "upright" : "folded");
      expect({ id, ...originalParts, hat: undefined, accessory: undefined }).toEqual({ id, ...rest, hat: undefined, accessory: undefined } as never);
      if (accessory !== "headphones") {
        // No headphones: the same hat and accessory.
        expect([now.hat, now.accessory]).toEqual([hat, accessory] as never);
      } else if (hat === "none") {
        // Headphones and no hat: worn as the hat now.
        expect([now.hat, now.accessory]).toEqual(["headphones", "none"]);
      } else {
        // Under a hat: the hat stays, the headphones come off.
        expect([now.hat, now.accessory]).toEqual([hat, "none"] as never);
      }
    }
  });

  test("a hat picked — none too — keeps the hash's headphones off", () => {
    const id = Object.keys(before).find((key) => before[key]!.look.accessory === "headphones" && before[key]!.look.hat === "none")!;
    expect(lookOf(id).hat).toBe("headphones");
    expect(lookOf(id, { hat: "none" }).hat).toBe("none");
    expect(lookOf(id, { hat: "beret" }).hat).toBe("beret");
  });
});

describe("the sign", () => {
  test("says DAWGSTER OFFICE, letter by letter, on the lobby's wall", () => {
    const rows = lettering("DAWGSTER OFFICE");
    expect(new Set(rows.map((row) => row.length)).size).toBe(1);
    expect(rows.map((row) => row.slice(0, 5))).toEqual(["TTTT.", "T...T", "T...T", "T...T", "T...T", "T...T", "TTTT."]);
    expect(SIGN).toEqual(sign("Dawgster Office"));
    expect(() => lettering("DAWGSTER HQ")).toThrow('no letter "H"');
    for (const stacked of [false, true]) {
      const layout = layoutOffice([], new Map(), 0, stacked);
      const lobby = layout.rooms[1]!;
      const { sign: at, clock } = wallOf(layout);
      expect(at.x).toBeGreaterThan(lobby.x);
      expect(clock.x + 9).toBeLessThanOrEqual(lobby.x + lobby.width);
    }
  });
});

describe("the other office", () => {
  test("has a door at the hall's end only when some agents are there", () => {
    // Its sign is a small canvas: a document of its own, not one another file left behind.
    const globals = borrowedGlobals();
    globals.borrow({ document: new Window().document });
    const doorways = (away: number) => {
      const layout = layoutOffice([{ id: "nouva", status: "idle", lead: true }], new Map(), away);
      const rects: number[][] = [];
      const context = new Proxy({}, { get: (_t, key) => (key === "fillRect" ? (...args: number[]) => rects.push(args) : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
      paintRooms(context, layout, "dark", true);
      return rects.filter(([x, , w]) => x === layout.width - 5 && w === 5).length;
    };
    try {
      expect(doorways(38)).toBe(1);
      expect(doorways(0)).toBe(0);
    } finally {
      globals.giveBack();
    }
  });
});

describe("a cat whose status changes", () => {
  const look = lookOf("nox");
  const as = (status: "idle" | "asleep") => [{ id: "nox", status, unavailable: false, look }];
  const onTheWay = (way: Point[], at: Point) =>
    way.some((a, i) => {
      const b = way[i + 1];
      return !!b && at.x >= Math.min(a.x, b.x) && at.x <= Math.max(a.x, b.x) && at.y >= Math.min(a.y, b.y) && at.y <= Math.max(a.y, b.y);
    });

  test("walks its way there — it is not there at once, nor ever off its way — and is there at the end", () => {
    const scene = new OfficeScene({ getContext: () => null } as unknown as HTMLCanvasElement);
    const idle = layoutOffice([{ id: "nox", status: "idle" }]);
    const asleep = layoutOffice([{ id: "nox", status: "asleep" }], idle.homes);
    scene.update(idle, as("idle"), 0, false);
    scene.update(asleep, as("asleep"), 1_000, false);
    const way = route(asleep, idle.places.get("nox")!, asleep.places.get("nox")!);
    expect(scene.walking("nox", 1_000)).toBe(true);
    for (let t = 1_000; t < 6_000; t += 250) expect(onTheWay(way, scene.positionOf("nox", t)!)).toBe(true);
    expect(scene.positionOf("nox", 1_500)).not.toEqual(scene.positionOf("nox", 1_000));
    const bed = asleep.places.get("nox")!;
    expect(scene.positionOf("nox", 60_000)).toEqual({ x: bed.x, y: bed.y });
    expect(scene.walking("nox", 60_000)).toBe(false);
  });

  test("when the page turns the rooms — made narrow, or wide — is simply in its place in the new office", () => {
    const scene = new OfficeScene({ getContext: () => null } as unknown as HTMLCanvasElement);
    const wide = layoutOffice([{ id: "nox", status: "idle" }]);
    const narrow = layoutOffice([{ id: "nox", status: "asleep" }], wide.homes, 0, true);
    scene.update(wide, as("idle"), 0, false);
    scene.update(narrow, as("asleep"), 1_000, false);
    expect(scene.walking("nox", 1_000)).toBe(false);
    expect(scene.positionOf("nox", 1_000)).toEqual({ x: narrow.places.get("nox")!.x, y: narrow.places.get("nox")!.y });
  });

  test("a floor that shrinks while a dog walks cannot leave it on the old floor", () => {
    const scene = new OfficeScene({ getContext: () => null } as unknown as HTMLCanvasElement);
    const mixed = [...as("idle"), ...["miso", "luna", "chai"].map((id) => ({ ...as("idle")[0]!, id }))];
    const first = layoutOffice(mixed, new Map(), 0, true);
    scene.update(first, mixed, 0, false);
    scene.update(layoutOffice([{ ...as("asleep")[0]! }, ...mixed.slice(1)], first.homes, 0, true), as("asleep"), 50, false);
    expect(scene.walking("nox", 100)).toBe(true);
    const smaller = layoutOffice(as("asleep"), first.homes, 0, true);
    scene.update(smaller, as("asleep"), 200, false);
    const { x, y } = smaller.places.get("nox")!;
    expect(scene.positionOf("nox", 200)).toEqual({ x, y });
  });

  test("with reduced motion is simply there", () => {
    const scene = new OfficeScene({ getContext: () => null } as unknown as HTMLCanvasElement);
    const idle = layoutOffice([{ id: "nox", status: "idle" }]);
    const asleep = layoutOffice([{ id: "nox", status: "asleep" }], idle.homes);
    scene.update(idle, as("idle"), 0, true);
    scene.update(asleep, as("asleep"), 1_000, true);
    expect(scene.walking("nox", 1_000)).toBe(false);
    expect(scene.positionOf("nox", 1_000)).toEqual({ x: asleep.places.get("nox")!.x, y: asleep.places.get("nox")!.y });
  });
});

describe("what is drawn over a cat", () => {
  test("one that cannot work sleeps in bed like the rest, no alert; at work or waiting while it cannot, the alert (0.8.15)", async () => {
    const { bubbleFor } = await import("@/commons/office/lib/scene");
    expect(bubbleFor({ status: "asleep", unavailable: true }, false)).toBe("zed");
    expect(bubbleFor({ status: "working", unavailable: true }, false)).toBe("alert");
    expect(bubbleFor({ status: "waiting", unavailable: false }, false)).toBe("question");
    expect(bubbleFor({ status: "working", unavailable: false }, true)).toBeNull();
    expect(bubbleFor({ status: "idle", unavailable: false }, false)).toBeNull();
  });
});
