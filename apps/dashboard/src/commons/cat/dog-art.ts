import { drawEars } from "./dog-ears";
import type { Look } from "./look";
import { drawEyewear, drawHat, drawOutfit, drawScarf } from "./dog-clothes";
import { COATS, FABRICS, line, oval, paw, rounded, shape, type Coat, type Fabric } from "./dog-paint";

type DogPose = "stand" | "step" | "sit" | "wave" | "sleep";
type Gaze = "center" | "left" | "right" | "closed";

function drawTail(ctx: CanvasRenderingContext2D, look: Look, coat: Coat): void {
  shape(ctx, coat.shade, () => {
    ctx.moveTo(67, 76);
    ctx.bezierCurveTo(76, 74, 74, 62, 82, 60);
    ctx.bezierCurveTo(92, 60, 87, 81, 69, 80);
  }, coat.ink);
  if (look.pattern === "tuxedo") oval(ctx, 82.5, 65, 3.1, 4.5, "#fff5e4", 0.45);
}

function drawFeet(ctx: CanvasRenderingContext2D, look: Look, pose: DogPose, coat: Coat): void {
  const shoes = look.outfit === "none" ? (look.pattern === "tuxedo" ? "#fff5e4" : coat.shade) : "#584950";
  if (pose === "sit") {
    oval(ctx, 32, 81, 10, 6, shoes, -0.22);
    oval(ctx, 64, 81, 10, 6, shoes, 0.22);
    return;
  }
  const moving = pose === "step";
  rounded(ctx, moving ? 28 : 31, moving ? 75 : 77, 15, 12, 5, shoes, coat.ink);
  rounded(ctx, moving ? 55 : 50, 77, 15, moving ? 13 : 12, 5, shoes, coat.ink);
  line(ctx, "#ffefce40", 1.15, () => {
    ctx.moveTo(moving ? 32 : 35, 84);
    ctx.lineTo(moving ? 41 : 43, 84);
    ctx.moveTo(moving ? 58 : 53, 84);
    ctx.lineTo(moving ? 65 : 61, 84);
  });
}

function drawWave(ctx: CanvasRenderingContext2D, sleeve: string, seam: string, paw: string): void {
  shape(ctx, sleeve, () => {
    ctx.moveTo(36, 62);
    ctx.quadraticCurveTo(26, 65, 20, 59);
    ctx.lineTo(17, 54);
    ctx.quadraticCurveTo(14, 52, 10, 56);
    ctx.bezierCurveTo(10, 63, 18, 73, 32, 72);
  }, seam);
  shape(ctx, paw, () => {
    ctx.moveTo(9, 58);
    ctx.quadraticCurveTo(5, 55, 6, 49);
    ctx.quadraticCurveTo(7, 46, 10, 47);
    ctx.quadraticCurveTo(14, 46, 16, 49);
    ctx.quadraticCurveTo(19, 52, 17, 56);
    ctx.quadraticCurveTo(14, 60, 9, 58);
  }, seam);
  line(ctx, "#613d3255", 0.9, () => {
    ctx.moveTo(10, 48.5);
    ctx.lineTo(10.5, 50);
    ctx.moveTo(13.5, 48.5);
    ctx.lineTo(14, 50.4);
  });
}

function drawArms(ctx: CanvasRenderingContext2D, look: Look, pose: DogPose, coat: Coat, fabric: Fabric): void {
  const sleeve = look.outfit === "none" ? coat.base : fabric.base;
  const seam = look.outfit === "none" ? coat.ink : fabric.shade;
  const paw = look.pattern === "tuxedo" ? "#fff5e4" : coat.light;
  if (pose !== "wave") {
    shape(ctx, sleeve, () => {
      ctx.moveTo(35, 58);
      ctx.bezierCurveTo(25, 59, 20, 69, 22, 78);
      ctx.quadraticCurveTo(25, 83, 30, 79);
      ctx.quadraticCurveTo(30, 72, 38, 68);
    }, seam);
    oval(ctx, 25.9, 76.6, 4.2, 3.8, paw, -0.12);
  }

  shape(ctx, sleeve, () => {
    ctx.moveTo(61, 58);
    ctx.bezierCurveTo(71, 59, 76, 69, 74, 78);
    ctx.quadraticCurveTo(71, 83, 66, 79);
    ctx.quadraticCurveTo(66, 72, 58, 68);
  }, seam);
  oval(ctx, 70.1, 76.6, 4.2, 3.8, paw, 0.12);
}

function drawBody(ctx: CanvasRenderingContext2D, look: Look, pose: DogPose, coat: Coat, fabric: Fabric): void {
  if (pose !== "sit") drawTail(ctx, look, coat);
  oval(ctx, 48, 88.2, 25, 3, "#35272935");
  drawFeet(ctx, look, pose, coat);
  drawArms(ctx, look, pose, coat, fabric);

  const top = look.outfit === "none" ? coat.base : fabric.base;
  const shade = look.outfit === "none" ? coat.shade : fabric.shade;
  shape(ctx, top, () => {
    ctx.moveTo(39, 56);
    ctx.quadraticCurveTo(48, 54, 57, 56);
    ctx.bezierCurveTo(63, 59, 70, 70, 67, 80);
    ctx.bezierCurveTo(65, 83, 31, 83, 29, 80);
    ctx.bezierCurveTo(26, 70, 33, 59, 39, 56);
  }, shade);
  line(ctx, "#fff0dc55", 1.4, () => {
    ctx.moveTo(33, 67);
    ctx.quadraticCurveTo(31, 74, 32, 77);
  });
  drawOutfit(ctx, look, coat, fabric);
  if (look.accessory === "scarf") drawScarf(ctx, fabric);
  if (look.outfit !== "none" || look.accessory === "scarf") {
    oval(ctx, 48, 67.5, 4.6, 4.6, "#8a4d1e");
    oval(ctx, 48, 67.1, 4.1, 4.1, "#ffd76d");
    paw(ctx, 48, 67.4, 5.4, "#80421d");
  }
}

function drawCoatPattern(ctx: CanvasRenderingContext2D, pattern: Look["pattern"], coat: Coat): void {
  if (pattern === "tuxedo") {
    shape(ctx, "#fff5e4", () => {
      ctx.moveTo(47, 18);
      ctx.quadraticCurveTo(49, 16, 51, 20);
      ctx.quadraticCurveTo(48, 31, 54, 44);
      ctx.quadraticCurveTo(48, 49, 42, 44);
      ctx.quadraticCurveTo(49, 28, 47, 18);
    });
  } else if (pattern === "tabby") {
    for (const side of [1, -1]) {
      ctx.save();
      ctx.translate(48, 0);
      ctx.scale(side, 1);
      shape(ctx, coat.patch, () => {
        ctx.moveTo(-17, 22);
        ctx.quadraticCurveTo(-10, 17, -6, 19);
        ctx.quadraticCurveTo(-5, 24, -11, 27);
        ctx.quadraticCurveTo(-17, 30, -21, 37);
        ctx.quadraticCurveTo(-21, 30, -17, 22);
      });
      line(ctx, coat.patch, 2.2, () => {
        ctx.moveTo(-23, 37);
        ctx.quadraticCurveTo(-20, 34, -18, 33);
      });
      ctx.restore();
    }
  }
}

function drawFace(ctx: CanvasRenderingContext2D, look: Look, coat: Coat, pose: DogPose): void {
  shape(ctx, coat.base, () => {
    ctx.moveTo(48, 15.5);
    ctx.bezierCurveTo(66, 14.8, 75, 25, 76, 39);
    ctx.bezierCurveTo(78, 54, 66, 63, 48, 64);
    ctx.bezierCurveTo(30, 63, 18, 54, 20, 39);
    ctx.bezierCurveTo(21, 25, 30, 14.8, 48, 15.5);
  }, coat.ink);
  shape(ctx, coat.light, () => {
    ctx.moveTo(24, 37);
    ctx.bezierCurveTo(25, 22, 36, 16, 48, 17);
    ctx.quadraticCurveTo(65, 18, 70, 29);
    ctx.bezierCurveTo(55, 25, 36, 26, 24, 37);
  });
  if (look.hat === "none" && look.pattern !== "tuxedo") {
    shape(ctx, coat.light, () => {
      ctx.moveTo(35, 19);
      ctx.quadraticCurveTo(41, 14, 40, 10);
      ctx.quadraticCurveTo(46, 11, 47, 15);
      ctx.quadraticCurveTo(54, 9, 59, 11);
      ctx.quadraticCurveTo(55, 15, 56, 19);
    });
    line(ctx, coat.ink, 1.4, () => {
      ctx.moveTo(35, 18);
      ctx.quadraticCurveTo(41, 14, 40, 10);
      ctx.quadraticCurveTo(46, 11, 47, 15);
      ctx.quadraticCurveTo(54, 9, 59, 11);
      ctx.quadraticCurveTo(55, 15, 56, 16);
    });
  }
  drawCoatPattern(ctx, look.pattern, coat);

  shape(ctx, look.pattern === "tuxedo" ? "#fff5e4" : coat.muzzle, () => {
    ctx.moveTo(48, 47);
    ctx.bezierCurveTo(41, 38, 29, 43, 25, 48);
    ctx.bezierCurveTo(28, 58, 38, 63, 48, 62.5);
    ctx.bezierCurveTo(59, 63, 68, 58, 71, 48);
    ctx.bezierCurveTo(67, 43, 55, 38, 48, 47);
  });
  oval(ctx, 31, 49.5, 3.5, 1.9, "#cf847c8c", 0.22);
  oval(ctx, 65, 49.5, 3.5, 1.9, "#cf847c8c", -0.22);
  line(ctx, coat.shade, 1.35, () => {
    ctx.moveTo(30, 33);
    ctx.quadraticCurveTo(34, 30, 38, 32);
    ctx.moveTo(58, 32);
    ctx.quadraticCurveTo(62, 30, 66, 33);
  });
  for (const x of [38, 58]) {
    oval(ctx, x, 50, 0.7, 0.7, "#995a477a");
    oval(ctx, x + 1.6, 51.7, 0.6, 0.6, "#995a477a");
  }
  if (pose === "wave" || pose === "stand" || pose === "step") {
    shape(ctx, "#593137", () => {
      ctx.moveTo(41, 54);
      ctx.quadraticCurveTo(48, 67, 55, 54);
      ctx.quadraticCurveTo(48, 55, 41, 54);
    });
    oval(ctx, 48, 58.2, 3.4, 2.85, "#ec827a");
    oval(ctx, 48, 57.5, 0.45, 1.2, "#bf5460");
  }
  line(ctx, "#81584d", 1.25, () => {
    ctx.moveTo(48, 51);
    ctx.lineTo(48, 54);
    ctx.quadraticCurveTo(43, 58, 40, 54);
    ctx.moveTo(48, 54);
    ctx.quadraticCurveTo(53, 58, 56, 54);
  });
  shape(ctx, "#4b3338", () => {
    ctx.moveTo(48, 46);
    ctx.bezierCurveTo(59, 45, 54, 51, 49, 52);
    ctx.bezierCurveTo(45, 52, 40, 48, 42, 47);
    ctx.quadraticCurveTo(44, 46, 48, 46);
  });
  oval(ctx, 47, 47.7, 2.1, 0.8, "#f1b99d8b", -0.1);
}

/** The base artwork for the portrait, full character, and sleeping head under the Office blanket. */
export function paintDog(ctx: CanvasRenderingContext2D, look: Look, pose: DogPose): void {
  const coat = COATS[look.fur];
  const fabric = FABRICS[look.outfitColor];
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (pose !== "sleep") drawBody(ctx, look, pose, coat, fabric);
  drawEars(ctx, look, coat);
  drawFace(ctx, look, coat, pose);
  if (pose === "wave") {
    const bare = look.outfit === "none";
    drawWave(ctx, bare ? coat.base : fabric.base, bare ? coat.ink : fabric.shade, look.pattern === "tuxedo" ? "#fff5e4" : coat.light);
    paw(ctx, 11.5, 53.1, 7.5, "#ae6250");
  }
  drawHat(ctx, look.hat, fabric);
  drawEyewear(ctx, look.accessory);
  ctx.restore();
}

/** The movable layer is only the eye ink and highlights, inside the fixed fur and eyewear. */
export function paintEyes(ctx: CanvasRenderingContext2D, look: Look, gaze: Gaze): void {
  if (look.accessory === "sunglasses") return;
  const iris = COATS[look.fur].iris;
  const offset = gaze === "left" ? -2.4 : gaze === "right" ? 2.4 : 0;
  ctx.save();
  ctx.lineCap = "round";
  for (const x of [35, 61]) {
    if (gaze === "closed") {
      line(ctx, look.fur === "black" ? "#efc388" : iris, 1.7, () => {
        ctx.moveTo(x - 4, 40);
        ctx.quadraticCurveTo(x, 44, x + 4, 40);
      });
      continue;
    }
    const cx = x + offset;
    const sleepy = look.eyes === "sleepy";
    const sparkly = look.eyes === "sparkly";
    const ry = sleepy ? 2.65 : sparkly ? 5.6 : 4.8;
    if (look.fur === "black") oval(ctx, cx, 40, 4.8, ry + 0.7, "#e8ba7b");
    oval(ctx, cx, 40, sleepy ? 4.1 : 4.35, ry, iris);
    oval(ctx, cx - 1.15, sleepy ? 39.35 : 38.65, sparkly ? 1.55 : 1.15, 1.15, "#fff6e6", -0.35);
    if (sparkly) oval(ctx, cx + 1.35, 42, 0.7, 0.85, "#ffddbd");
  }
  ctx.restore();
}
