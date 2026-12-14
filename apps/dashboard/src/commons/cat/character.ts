import type { Look } from "./look";

export type Pose = "stand" | "step" | "sit" | "wave" | "sleep";
export type Gaze = "center" | "left" | "right" | "closed";

export const DAWGSTER_LOOK: Look = {
  fur: "ginger",
  pattern: "plain",
  ears: "folded",
  outfit: "hoodie",
  outfitColor: "charcoal",
  hat: "none",
  accessory: "none",
  eyes: "sparkly",
};

export function eyeFrameAt(now: number, offset: number): Gaze {
  const time = (now + offset) % 6_200;
  if (time < 170) return "closed";
  if (time >= 1_400 && time < 2_000) return "left";
  if (time >= 4_100 && time < 4_650) return "right";
  return "center";
}
