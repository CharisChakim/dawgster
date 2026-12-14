/**
 * The furniture as canvases, made once per piece and palette and kept: what the Office copies each frame besides cats.
 */

import { canvasOf, setPixel } from "@/commons/cat/sprite";
import { paintOfficePiece, type OfficePiece } from "../art/soft-furniture";
import type { Theme } from "./rooms";
import { SOFA_WIDTH } from "./layout";

const cache = new Map<string, HTMLCanvasElement>();
const detailed = new Map<string, HTMLCanvasElement>();
const FURNITURE_SIZE: Record<OfficePiece, [number, number]> = {
  desk: [40, 12],
  "lead-desk": [40, 12],
  laptop: [16, 11],
  "bed-back": [34, 10],
  "bed-front": [34, 12],
  "sofa-back": [SOFA_WIDTH, 6],
  "sofa-front": [SOFA_WIDTH, 10],
};

/** A pixel map of symbols, in a palette. */
export function mapSprite(name: string, rows: readonly string[], palette: Record<string, string>): HTMLCanvasElement {
  const key = `${name}:${JSON.stringify(palette)}`;
  let sprite = cache.get(key);
  if (!sprite) {
    sprite = canvasOf(rows[0]?.length ?? 0, rows.length, (image) =>
      rows.forEach((row, y) => [...row].forEach((symbol, x) => symbol !== "." && palette[symbol] && setPixel(image, x, y, palette[symbol]!))),
    );
    cache.set(key, sprite);
  }
  return sprite;
}

export function drawFurniture(context: CanvasRenderingContext2D, piece: OfficePiece, x: number, y: number, theme: Theme): void {
  const [width, height] = FURNITURE_SIZE[piece];
  const key = `${piece}:${theme}`;
  let sprite = detailed.get(key);
  if (!sprite) {
    sprite = document.createElement("canvas");
    sprite.width = width * 2;
    sprite.height = height * 2;
    const drawing = sprite.getContext("2d");
    if (drawing) {
      drawing.scale(2, 2);
      paintOfficePiece(drawing, piece, 0, 0, theme);
      detailed.set(key, sprite);
    }
  }
  context.drawImage(sprite, x, y, width, height);
}
