import { line, shape, type Coat } from "./dog-paint";
import type { Look } from "./look";

type Context = CanvasRenderingContext2D;

function alertEar(ctx: Context, coat: Coat): void {
  shape(ctx, coat.shade, () => {
    ctx.moveTo(-34, 38);
    ctx.bezierCurveTo(-38, 25, -35, 4, -30, 4);
    ctx.quadraticCurveTo(-21, 5, -10, 22);
  }, coat.ink, 1.6);
  shape(ctx, "#efaa8e", () => {
    ctx.moveTo(-30, 31);
    ctx.quadraticCurveTo(-34, 14, -29, 10);
    ctx.quadraticCurveTo(-24, 12, -18, 23);
  });
  shape(ctx, "#ffe6b9", () => {
    ctx.moveTo(-32, 30);
    ctx.lineTo(-30, 21);
    ctx.lineTo(-28, 25);
    ctx.lineTo(-24, 19);
    ctx.lineTo(-22, 29);
  });
}

function foldedEar(ctx: Context, coat: Coat): void {
  shape(ctx, coat.shade, () => {
    ctx.moveTo(-18, 23);
    ctx.bezierCurveTo(-29, 10, -41, 11, -36, 29);
    ctx.quadraticCurveTo(-35, 37, -27, 41);
  }, coat.ink, 1.6);
  shape(ctx, coat.base, () => {
    ctx.moveTo(-38, 21);
    ctx.quadraticCurveTo(-34, 9, -19, 22);
    ctx.quadraticCurveTo(-30, 23, -35, 33);
    ctx.quadraticCurveTo(-38, 30, -38, 21);
  }, coat.ink);
  line(ctx, coat.light, 1.8, () => {
    ctx.moveTo(-35, 22);
    ctx.quadraticCurveTo(-33, 17, -28, 19);
  });
}

function floppyEar(ctx: Context, coat: Coat): void {
  shape(ctx, coat.shade, () => {
    ctx.moveTo(-16, 23);
    ctx.bezierCurveTo(-24, 12, -35, 19, -37, 31);
    ctx.bezierCurveTo(-40, 45, -38, 56, -31, 58);
    ctx.bezierCurveTo(-22, 59, -18, 47, -17, 40);
  }, coat.ink, 1.7);
  shape(ctx, "#d296867d", () => {
    ctx.moveTo(-32, 27);
    ctx.quadraticCurveTo(-39, 45, -32, 52);
    ctx.quadraticCurveTo(-26, 54, -27, 34);
  });
  line(ctx, "#ffe1bd66", 1.55, () => {
    ctx.moveTo(-34, 31);
    ctx.quadraticCurveTo(-37, 41, -34, 46);
  });
}

const earShapes = { folded: foldedEar, upright: alertEar, floppy: floppyEar };

export function drawEars(ctx: Context, look: Look, coat: Coat): void {
  for (const side of [1, -1]) {
    const style = look.ears === "mixed" ? (side === 1 ? "folded" : "floppy") : look.ears;
    ctx.save();
    ctx.translate(48, 0);
    ctx.scale(side, 1);
    earShapes[style](ctx, coat);
    ctx.restore();
  }
}
