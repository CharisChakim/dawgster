import type { Look } from "./look";
import { line, oval, rounded, shape, type Coat, type Fabric } from "./dog-paint";

function drawHood(ctx: CanvasRenderingContext2D, fabric: Fabric): void {
  oval(ctx, 48, 60, 17, 10, fabric.shade);
  line(ctx, fabric.light, 1.5, () => {
    ctx.moveTo(34, 61);
    ctx.quadraticCurveTo(48, 71, 62, 61);
  });
  line(ctx, "#fff1dc", 1.3, () => {
    ctx.moveTo(44, 66);
    ctx.lineTo(42, 74);
    ctx.moveTo(52, 66);
    ctx.lineTo(54, 73);
  });
  shape(ctx, fabric.shade, () => {
    ctx.moveTo(41, 75);
    ctx.lineTo(55, 75);
    ctx.lineTo(59, 81);
    ctx.quadraticCurveTo(48, 86, 37, 81);
  });
}

export function drawOutfit(ctx: CanvasRenderingContext2D, look: Look, coat: Coat, fabric: Fabric): void {
  if (look.outfit === "none") {
    oval(ctx, 48, 70, 10, 11, look.pattern === "tuxedo" ? "#fff5e4" : coat.muzzle);
    return;
  }
  if (look.outfit === "hoodie") {
    drawHood(ctx, fabric);
    return;
  }
  if (look.outfit === "tee") {
    line(ctx, fabric.shade, 2, () => {
      ctx.moveTo(37, 60);
      ctx.quadraticCurveTo(48, 72, 59, 60);
    });
    oval(ctx, 56, 71, 2.4, 2.4, fabric.light);
    return;
  }
  shape(ctx, "#f5e7d2", () => {
    ctx.moveTo(39, 59);
    ctx.lineTo(57, 59);
    ctx.lineTo(52, 83);
    ctx.lineTo(44, 83);
  });
  shape(ctx, fabric.shade, () => {
    ctx.moveTo(35, 59);
    ctx.lineTo(42, 60);
    ctx.lineTo(48, 78);
    ctx.lineTo(37, 67);
    ctx.moveTo(61, 59);
    ctx.lineTo(54, 60);
    ctx.lineTo(48, 78);
    ctx.lineTo(59, 67);
  });
  line(ctx, fabric.light, 1.15, () => {
    ctx.moveTo(34, 76);
    ctx.lineTo(39, 76);
    ctx.moveTo(57, 76);
    ctx.lineTo(62, 76);
  });
}

export function drawScarf(ctx: CanvasRenderingContext2D, fabric: Fabric): void {
  shape(ctx, fabric.shade, () => {
    ctx.moveTo(57, 59);
    ctx.quadraticCurveTo(62, 66, 61, 79);
    ctx.lineTo(55, 79);
    ctx.quadraticCurveTo(55, 68, 51, 63);
  });
  shape(ctx, fabric.base, () => {
    ctx.moveTo(31, 55);
    ctx.quadraticCurveTo(48, 63, 64, 54);
    ctx.lineTo(65, 61);
    ctx.quadraticCurveTo(51, 72, 30, 62);
  }, fabric.shade);
  line(ctx, fabric.light, 1.25, () => {
    ctx.moveTo(34, 61);
    ctx.quadraticCurveTo(48, 67, 61, 59);
  });
}

export function drawHat(ctx: CanvasRenderingContext2D, hat: Look["hat"], fabric: Fabric): void {
  if (hat === "none") return;
  if (hat === "headband") {
    shape(ctx, fabric.base, () => {
      ctx.moveTo(25, 25);
      ctx.quadraticCurveTo(48, 17, 71, 25);
      ctx.lineTo(72, 29);
      ctx.quadraticCurveTo(47, 22, 24, 30);
    }, fabric.shade);
    return;
  }
  if (hat === "headphones") {
    line(ctx, fabric.shade, 4, () => {
      ctx.moveTo(24, 37);
      ctx.bezierCurveTo(19, 11, 76, 11, 72, 37);
    });
    rounded(ctx, 18, 33, 10, 15, 4, fabric.base, fabric.shade);
    rounded(ctx, 68, 33, 10, 15, 4, fabric.base, fabric.shade);
    rounded(ctx, 21, 35, 3, 10, 1.5, fabric.light);
    rounded(ctx, 71, 35, 3, 10, 1.5, fabric.light);
    return;
  }
  if (hat === "beret") {
    shape(ctx, fabric.base, () => {
      ctx.moveTo(27, 21);
      ctx.bezierCurveTo(23, 16, 41, 7, 58, 11);
      ctx.quadraticCurveTo(72, 14, 69, 23);
      ctx.quadraticCurveTo(49, 20, 31, 25);
    }, fabric.shade);
    line(ctx, fabric.shade, 2, () => {
      ctx.moveTo(50, 12);
      ctx.lineTo(53, 8);
    });
    return;
  }

  const shell = hat === "helmet" ? { base: "#858d96", light: "#d1d4d4", shade: "#50545f" } : fabric;
  shape(ctx, shell.base, () => {
    ctx.moveTo(26, 26);
    ctx.bezierCurveTo(28, 9, 39, 8, 48, 8);
    ctx.bezierCurveTo(58, 8, 69, 10, 70, 26);
    ctx.quadraticCurveTo(48, 21, 26, 26);
  }, shell.shade);
  line(ctx, shell.light, 1.7, () => {
    ctx.moveTo(34, 19);
    ctx.quadraticCurveTo(43, 11, 55, 13);
  });
  if (hat === "beanie") {
    rounded(ctx, 25, 21, 46, 7, 3, shell.shade);
    oval(ctx, 49, 7, 4.8, 4.7, shell.light);
  } else if (hat === "cap") {
    shape(ctx, shell.shade, () => {
      ctx.moveTo(28, 24);
      ctx.quadraticCurveTo(59, 18, 76, 26);
      ctx.quadraticCurveTo(65, 31, 46, 26);
      ctx.quadraticCurveTo(35, 24, 28, 27);
    });
  } else {
    rounded(ctx, 25, 22, 46, 6, 3, shell.shade);
    rounded(ctx, 44, 15, 8, 8, 2.5, "#edb561", shell.shade);
  }
}

export function drawEyewear(ctx: CanvasRenderingContext2D, accessory: Look["accessory"]): void {
  if (accessory !== "glasses" && accessory !== "sunglasses" && accessory !== "photochromic") return;
  const fill = accessory === "sunglasses" ? "#323243" : accessory === "photochromic" ? "#8b6ca652" : "#fff3de18";
  line(ctx, "#4d414e", 2, () => {
    ctx.moveTo(42, 38);
    ctx.quadraticCurveTo(48, 34, 54, 38);
  });
  for (const x of [35, 61]) {
    rounded(ctx, x - 10, 32.5, 20, 15, 5.5, fill, "#4d414e");
    line(ctx, "#ffeed46e", 1.1, () => {
      ctx.moveTo(x - 6.5, 36);
      ctx.lineTo(x - 3, 35);
    });
  }
}
