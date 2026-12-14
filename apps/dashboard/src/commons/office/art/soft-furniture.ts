import { paw } from "@/commons/cat/dog-paint";

export type OfficePiece = "desk" | "lead-desk" | "laptop" | "bed-back" | "bed-front" | "sofa-back" | "sofa-front";
type Theme = "light" | "dark";

interface FurnishingColors {
  walnut: string;
  woodLight: string;
  woodEdge: string;
  leadWood: string;
  leadLight: string;
  brass: string;
  sage: string;
  sageLight: string;
  sageEdge: string;
  slate: string;
  slateLight: string;
  slateEdge: string;
  linen: string;
  linenEdge: string;
}

const FURNISHING_COLORS: Record<Theme, FurnishingColors> = {
  light: {
    walnut: "#a2755a", woodLight: "#c49878", woodEdge: "#7f5746",
    leadWood: "#795445", leadLight: "#a3775d", brass: "#efcb83",
    sage: "#7f9b89", sageLight: "#9bb4a2", sageEdge: "#5a786b",
    slate: "#7a92ac", slateLight: "#a1b5ca", slateEdge: "#586e86",
    linen: "#f9eddb", linenEdge: "#d5c5b1",
  },
  dark: {
    walnut: "#94694e", woodLight: "#ba8d6c", woodEdge: "#644638",
    leadWood: "#745143", leadLight: "#9d7159", brass: "#e4ba72",
    sage: "#658b79", sageLight: "#87a895", sageEdge: "#46695c",
    slate: "#647f9b", slateLight: "#8ea6bc", slateEdge: "#435d77",
    linen: "#e2d5c5", linenEdge: "#a99a91",
  },
};

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number, fill: string, edge?: string): void {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = edge;
    ctx.stroke();
  }
}

function seam(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, endX: number, endY: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.lineWidth = 0.55;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function desk(ctx: CanvasRenderingContext2D, colors: FurnishingColors, lead: boolean): void {
  const wood = lead ? colors.leadWood : colors.walnut;
  const top = lead ? colors.leadLight : colors.woodLight;
  rounded(ctx, 2.2, 7, 4, 4.8, 1.1, colors.woodEdge);
  rounded(ctx, 33.8, 7, 4, 4.8, 1.1, colors.woodEdge);
  rounded(ctx, 1, 1, 38, 8.3, 2, wood, colors.woodEdge);
  rounded(ctx, 0.5, 0.4, 39, 3.7, 1.65, top, colors.woodEdge);
  seam(ctx, "#fff2d54d", 3, 1.4, 37, 1.4);
  if (lead) {
    rounded(ctx, 15.8, 5.15, 8.4, 2.9, 0.85, colors.brass);
    seam(ctx, colors.woodEdge, 18.2, 6.6, 21.8, 6.6);
  } else {
    rounded(ctx, 4.7, 4.9, 11, 3.3, 0.9, colors.woodEdge);
    seam(ctx, top, 8.2, 6.45, 12.2, 6.45);
  }
}

function laptop(ctx: CanvasRenderingContext2D, colors: FurnishingColors): void {
  rounded(ctx, 1.2, 8.6, 13.6, 2.15, 0.8, colors.slateEdge);
  rounded(ctx, 0.55, 0.45, 14.9, 9.15, 1.8, colors.slate, colors.slateEdge);
  seam(ctx, colors.slateLight, 2.4, 1.7, 13.5, 1.7);
  paw(ctx, 8, 5.3, 4.7, colors.linen);
}

function bedBack(ctx: CanvasRenderingContext2D, colors: FurnishingColors): void {
  rounded(ctx, 0.4, 0.45, 33.2, 9.3, 3.1, colors.walnut, colors.woodEdge);
  rounded(ctx, 3.4, 1.7, 27.2, 4.6, 1.8, colors.woodLight);
  rounded(ctx, 3.3, 5.3, 27.4, 4.6, 1.9, colors.linen, colors.linenEdge);
  seam(ctx, "#fff8e4b3", 6, 6.45, 28, 6.45);
}

function bedFront(ctx: CanvasRenderingContext2D, colors: FurnishingColors): void {
  rounded(ctx, 1, 8, 4, 3.8, 0.9, colors.woodEdge);
  rounded(ctx, 29, 8, 4, 3.8, 0.9, colors.woodEdge);
  rounded(ctx, 0.4, 1.1, 33.2, 9.2, 2.6, colors.walnut, colors.woodEdge);
  // The rolled upper edge stays at the original blanket line, just below the sleeping face.
  rounded(ctx, 2.75, 0.35, 28.5, 8.65, 2.15, colors.slate, colors.slateEdge);
  rounded(ctx, 3.05, 0.55, 27.9, 2.15, 1.0, colors.slateLight);
  for (const x of [9, 17, 25]) seam(ctx, "#f5e9d74d", x, 4.2, x, 6.25);
}

function sofaBack(ctx: CanvasRenderingContext2D, colors: FurnishingColors): void {
  rounded(ctx, 2.1, 0.4, 95.8, 5.55, 2.3, colors.sageEdge);
  for (const x of [3.7, 35, 66.3]) {
    rounded(ctx, x, 1.05, 30, 4.75, 1.65, colors.sage);
    seam(ctx, colors.sageLight, x + 1.6, 1.85, x + 28.4, 1.85);
  }
}

function sofaFront(ctx: CanvasRenderingContext2D, colors: FurnishingColors): void {
  rounded(ctx, 2.7, 7.1, 4.1, 2.7, 0.85, colors.woodEdge);
  rounded(ctx, 93.2, 7.1, 4.1, 2.7, 0.85, colors.woodEdge);
  rounded(ctx, 0.45, 2.85, 99.1, 5.3, 1.8, colors.sageEdge);
  for (const x of [3.7, 35, 66.3]) {
    rounded(ctx, x, 2.8, 30, 3.25, 1.35, colors.sageLight);
    seam(ctx, colors.sage, x + 1.5, 5.25, x + 28.5, 5.25);
  }
  rounded(ctx, 0.35, 0.4, 4.5, 6.1, 1.8, colors.sage, colors.sageEdge);
  rounded(ctx, 95.15, 0.4, 4.5, 6.1, 1.8, colors.sage, colors.sageEdge);
}

const PAINTERS: Record<OfficePiece, (ctx: CanvasRenderingContext2D, colors: FurnishingColors) => void> = {
  desk: (ctx, colors) => desk(ctx, colors, false),
  "lead-desk": (ctx, colors) => desk(ctx, colors, true),
  laptop,
  "bed-back": bedBack,
  "bed-front": bedFront,
  "sofa-back": sofaBack,
  "sofa-front": sofaFront,
};

/** Furniture shares the original logical footprint and front/back split, independent of the render scale. */
export function paintOfficePiece(ctx: CanvasRenderingContext2D, piece: OfficePiece, x: number, y: number, theme: Theme): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  PAINTERS[piece](ctx, FURNISHING_COLORS[theme]);
  ctx.restore();
}
