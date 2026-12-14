import type { Look } from "./look";

export interface Coat {
  base: string;
  light: string;
  shade: string;
  patch: string;
  muzzle: string;
  ink: string;
  iris: string;
}

export interface Fabric {
  base: string;
  light: string;
  shade: string;
}

export const COATS: Record<Look["fur"], Coat> = {
  ginger: { base: "#e6a35e", light: "#ffca83", shade: "#ac673f", patch: "#bf7546", muzzle: "#ffebcc", ink: "#59372d", iris: "#332329" },
  grey: { base: "#9fa9b8", light: "#c9d3dd", shade: "#66778b", patch: "#78879d", muzzle: "#f2ede6", ink: "#3c495c", iris: "#293447" },
  black: { base: "#616270", light: "#868594", shade: "#383945", patch: "#454555", muzzle: "#e7decd", ink: "#30303b", iris: "#221e2b" },
  white: { base: "#f3e5d3", light: "#fff6e7", shade: "#b9a498", patch: "#d4bcb0", muzzle: "#fff5e6", ink: "#785c54", iris: "#46332f" },
  brown: { base: "#ad7c63", light: "#d9a787", shade: "#734b3d", patch: "#895e4c", muzzle: "#f6dbc1", ink: "#55382f", iris: "#34252b" },
  cream: { base: "#d8b68b", light: "#f4dab2", shade: "#a48a70", patch: "#b89869", muzzle: "#fff0d8", ink: "#6b503d", iris: "#473026" },
};

export const FABRICS: Record<Look["outfitColor"], Fabric> = {
  blue: { base: "#638ca7", light: "#9ec1d4", shade: "#3b5d78" },
  lime: { base: "#9fb560", light: "#c8d893", shade: "#687c39" },
  peach: { base: "#e59a7d", light: "#ffc4aa", shade: "#a86553" },
  charcoal: { base: "#575966", light: "#858593", shade: "#373844" },
  sage: { base: "#83a797", light: "#b5ccbc", shade: "#51766d" },
  lilac: { base: "#a99bc5", light: "#d3c6e5", shade: "#70658e" },
  white: { base: "#e5ddd4", light: "#fff7ea", shade: "#a8a1a0" },
};

export function shape(ctx: CanvasRenderingContext2D, fill: string, trace: () => void, edge?: string, width = 1.25): void {
  ctx.beginPath();
  trace();
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.lineWidth = width;
    ctx.strokeStyle = edge;
    ctx.stroke();
  }
}

export function line(ctx: CanvasRenderingContext2D, color: string, width: number, trace: () => void): void {
  ctx.beginPath();
  trace();
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, angle = 0): void {
  shape(ctx, fill, () => ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2));
}

export function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, edge?: string): void {
  shape(ctx, fill, () => ctx.roundRect(x, y, w, h, r), edge);
}

/** The same embroidered paw on the dogs' outfits and the studio fittings. */
export function paw(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 10, size / 10);
  oval(ctx, 0, 1.9, 3.6, 2.5, fill);
  oval(ctx, -3.55, -1.25, 1.2, 1.65, fill, -0.46);
  oval(ctx, 0, -3.05, 1.35, 1.8, fill);
  oval(ctx, 3.55, -1.25, 1.2, 1.65, fill, 0.46);
  ctx.restore();
}
