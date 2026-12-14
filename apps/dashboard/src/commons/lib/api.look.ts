/** The Look editor offers the same choices the server accepts. LookParts checks both lists at compile time. */

import { control, post } from "./api.client";
import type { AgentLook, LookParts } from "@nouride/wire";

export const LOOK_PARTS: LookParts = {
  fur: { key: "fur", values: ["ginger", "grey", "black", "white", "brown", "cream"] },
  pattern: { key: "pattern", values: ["plain", "tabby", "tuxedo"] },
  ears: { key: "ears", values: ["folded", "floppy", "upright", "mixed"] },
  outfit: { key: "outfit", values: ["none", "hoodie", "tee", "jacket"] },
  outfitColor: { key: "outfit_color", values: ["blue", "lime", "peach", "charcoal", "sage", "lilac", "white"] },
  hat: { key: "hat", values: ["none", "beanie", "cap", "beret", "headband", "headphones", "helmet"] },
  accessory: { key: "accessory", values: ["none", "glasses", "sunglasses", "scarf", "photochromic"] },
  eyes: { key: "eyes", values: ["round", "sleepy", "sparkly"] },
};

export const lookApi = {
  /** Operator and up. A part sent empty is its own again, from the agent's id. */
  setAgentLook: (id: string, look: Partial<Record<keyof AgentLook, string>>) => post<{ ok: true }>(`${control}/agents/${id}/look`, look),
};
