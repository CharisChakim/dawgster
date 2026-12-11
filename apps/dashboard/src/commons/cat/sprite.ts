import type { Gaze, Pose } from "./character";
import { paintDog, paintEyes } from "./dog-art";
import type { Look } from "./look";

export const PORTRAIT_FRAME = 96;
const CACHE_LIMIT = 128;
const cache = new Map<string, HTMLCanvasElement>();

export function canvasOf(width: number, height: number, paint: (image: ImageData) => void): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const image = context.createImageData(width, height);
  paint(image);
  context.putImageData(image, 0, 0);
  return canvas;
}

export function setPixel(image: ImageData, x: number, y: number, color: string): void {
  const at = (y * image.width + x) * 4;
  image.data[at] = Number.parseInt(color.slice(1, 3), 16);
  image.data[at + 1] = Number.parseInt(color.slice(3, 5), 16);
  image.data[at + 2] = Number.parseInt(color.slice(5, 7), 16);
  image.data[at + 3] = 255;
}

type Crop = { x: number; y: number; edge: number };

function onPortrait(context: CanvasRenderingContext2D, crop: Crop, density: number, draw: () => void): void {
  context.save();
  context.setTransform(density, 0, 0, density, -crop.x * density, -crop.y * density);
  context.clearRect(crop.x, crop.y, crop.edge, crop.edge);
  draw();
  context.restore();
}

export function paintPortrait(context: CanvasRenderingContext2D, look: Look, pose: Pose, crop: Crop, density: number, separateEyes: boolean): void {
  onPortrait(context, crop, density, () => {
    if (density === 1) {
      context.drawImage(dogSprite(look, pose, separateEyes ? "bare" : undefined), 0, 0);
    } else {
      paintDog(context, look, pose);
      if (!separateEyes) paintEyes(context, look, pose === "sleep" ? "closed" : "center");
    }
  });
}

export function paintPortraitEyes(context: CanvasRenderingContext2D, look: Look, crop: Crop, density: number): void {
  onPortrait(context, crop, density, () => paintEyes(context, look, "center"));
}

/** The Office and portraits share the same painted poses. Eye frames stay cached between Office redraws. */
export function dogSprite(look: Look, pose: Pose, eyes: Gaze | "bare" = "center"): HTMLCanvasElement {
  const gaze = pose === "sleep" && eyes !== "bare" ? "closed" : eyes;
  const key = `${JSON.stringify(look)}:${pose}:${gaze}`;
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const sprite = document.createElement("canvas");
  sprite.width = PORTRAIT_FRAME;
  sprite.height = PORTRAIT_FRAME;
  const context = sprite.getContext("2d");
  if (context) {
    if (gaze === "bare") {
      paintDog(context, look, pose);
    } else {
      context.drawImage(dogSprite(look, pose, "bare"), 0, 0);
      paintEyes(context, look, gaze);
    }
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    cache.set(key, sprite);
  }
  return sprite;
}
