/** The dashboard stores the selected features in the agent’s [look] section. Omitted ears follow the coat pattern. */
/** Each part: its key in a pack's `[look]`, and the words it takes. */
export const LOOK_PARTS = {
  fur: { key: "fur", values: ["ginger", "grey", "black", "white", "brown", "cream"] },
  pattern: { key: "pattern", values: ["plain", "tabby", "tuxedo"] },
  ears: { key: "ears", values: ["folded", "floppy", "upright", "mixed"] },
  outfit: { key: "outfit", values: ["none", "hoodie", "tee", "jacket"] },
  outfitColor: { key: "outfit_color", values: ["blue", "lime", "peach", "charcoal", "sage", "lilac", "white"] },
  hat: { key: "hat", values: ["none", "beanie", "cap", "beret", "headband", "headphones", "helmet"] },
  accessory: { key: "accessory", values: ["none", "glasses", "sunglasses", "scarf", "photochromic"] },
  eyes: { key: "eyes", values: ["round", "sleepy", "sparkly"] },
} as const;

type Words<Part extends keyof typeof LOOK_PARTS> = (typeof LOOK_PARTS)[Part]["values"][number];

export interface AgentLook {
  fur?: Words<"fur">;
  pattern?: Words<"pattern">;
  ears?: Words<"ears">;
  outfit?: Words<"outfit">;
  outfitColor?: Words<"outfitColor">;
  hat?: Words<"hat">;
  accessory?: Words<"accessory">;
  eyes?: Words<"eyes">;
}
