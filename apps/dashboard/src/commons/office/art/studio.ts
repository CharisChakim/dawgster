import { line, oval, paw, rounded, shape } from "@/commons/cat/dog-paint";
import { WALL, type OfficeLayout, type OfficeRoom } from "../lib/layout";

type Context = CanvasRenderingContext2D;

const SHELL = {
  light: { paint: ["#ffe5b8", "#d8e2c9", "#f4dbcc"], floor: ["#ebcda7", "#e6c6a8", "#ead2bb"], beam: "#fffbe964", seam: "#96614134", shade: "#773b2321" },
  dark: { paint: ["#654637", "#2b4943", "#393852"], floor: ["#583e31", "#423831", "#423945"], beam: "#fff3be15", seam: "#19111766", shade: "#110b1633" },
};

export function studioFloor(ctx: Context, room: OfficeRoom, i: number, dark: boolean): void {
  const { x, y, width, height } = room;
  const colors = SHELL[dark ? "dark" : "light"];
  ctx.fillStyle = colors.paint[i]!;
  ctx.fillRect(x, y, width, WALL);
  ctx.fillStyle = colors.seam;
  for (let col = x + 6; col < x + width; col += 8) ctx.fillRect(col, y, 0.5, WALL);
  ctx.fillStyle = colors.floor[i]!;
  ctx.fillRect(x, y + WALL, width, height - WALL);
  const end = y + height;
  // Stagger the boards so the floor has depth without a checkerboard behind the names.
  for (let row = 0, top = y + WALL; top < end; row++, top += 11) {
    ctx.fillStyle = colors.seam;
    ctx.fillRect(x, top, width, 0.5);
    for (let col = x + 5 + ((row * 23) % 51); col < x + width; col += 51) {
      ctx.fillRect(col, top, 0.5, Math.min(11, end - top));
    }
    ctx.fillStyle = dark ? "#ffcfa70e" : "#fff6d839";
    ctx.fillRect(x, top + 0.5, width, 0.65);
  }
  ctx.fillStyle = colors.shade;
  ctx.fillRect(x, y + WALL, width, 4);
  ctx.fillRect(x, y + WALL, 4, height - WALL);
  ctx.fillStyle = dark ? "#302227" : "#ad7653";
  ctx.fillRect(x, y + WALL - 3, width, 3);
  ctx.fillStyle = colors.beam;
  ctx.fillRect(x, y + WALL - 3, width, 0.75);
}

// A miniature panorama behind a timber frame. The daylight patch sits beneath furniture and agents.
function panorama(ctx: Context, x: number, y: number, width: number, day: boolean, dark: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  if (day) {
    shape(ctx, SHELL[dark ? "dark" : "light"].beam, () => {
      ctx.moveTo(0, WALL - 5);
      ctx.lineTo(width, WALL - 5);
      ctx.lineTo(width - 18, WALL + 29);
      ctx.lineTo(-18, WALL + 29);
    });
  }
  rounded(ctx, -1, 0, width + 2, 23, 3, "#76513e");
  rounded(ctx, 0, 1, width, 21, 2, day ? "#a1d6ea" : "#252957");
  if (day) {
    oval(ctx, width * 0.82, 7, 3.5, 3.5, "#ffdf82");
    rounded(ctx, 4, 6, 11, 2.2, 1.1, "#fffbee");
    oval(ctx, 10, 6, 2.8, 2, "#fffbee");
  } else {
    oval(ctx, width * 0.82, 7, 3.5, 3.5, "#ffedb1");
    oval(ctx, width * 0.82 - 1.6, 5.9, 3, 3, "#252957");
    for (const dx of [4, 12, 18, 23, 29, 41]) oval(ctx, dx, 3 + dx % 7, 0.55, 0.55, "#fffbd9");
  }
  for (const [height, color] of [[13, day ? "#79a5aa" : "#535082"], [17, day ? "#579584" : "#34395b"]] as const) {
    shape(ctx, color, () => {
      ctx.moveTo(0, height);
      ctx.quadraticCurveTo(width * 0.2, height + 5, width * 0.4, height - 2);
      ctx.quadraticCurveTo(width * 0.55, height - 7, width, height + 2);
      ctx.lineTo(width, 21);
      ctx.lineTo(0, 21);
    });
  }
  for (const dx of [3, 7, width - 4, width - 11]) {
    shape(ctx, day ? "#336a61" : "#1e243e", () => {
      ctx.moveTo(dx, 11 + dx % 4);
      ctx.lineTo(dx + 3, 21);
      ctx.lineTo(dx - 3, 21);
    });
  }
  const trim = dark ? "#bb8c65" : "#fff2d7";
  for (const dx of [width / 3, width * 2 / 3]) rounded(ctx, dx - 0.7, 0.6, 1.4, 21, 0.5, trim);
  rounded(ctx, -2.6, 20.5, width + 5.2, 2.8, 1, trim, "#8d5d48");
  ctx.restore();
}

function pendant(ctx: Context, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#674337";
  ctx.fillRect(-0.6, 0, 1.2, 10);
  oval(ctx, 0, 17, 10, 8, "#ffde7521");
  oval(ctx, 0, 16, 4, 4, "#fff4b1");
  shape(ctx, "#ec963b", () => {
    ctx.moveTo(-8, 15);
    ctx.bezierCurveTo(-7, 6, 7, 6, 8, 15);
  }, "#8e4f2c", 0.75);
  rounded(ctx, -9, 14, 18, 2.5, 1, "#ffc960", "#985539");
  ctx.restore();
}

function tree(ctx: Context, x: number, y: number): void {
  oval(ctx, x, y, 10, 2.5, "#62371b3d");
  for (const side of [1, -1]) {
    line(ctx, "#456753", 1.1, () => {
      ctx.moveTo(x, y - 7);
      ctx.quadraticCurveTo(x, y - 20, x + 6 * side, y - 24);
    });
    oval(ctx, x + side * 5, y - 21, 4, 8, side === 1 ? "#497b62" : "#6c9d68", side * 0.52);
    oval(ctx, x + side * 6, y - 13, 3.8, 7.5, side === 1 ? "#8eb669" : "#467c67", side * 1.1);
  }
  oval(ctx, x, y - 25, 4.1, 8.7, "#598f68", -0.14);
  rounded(ctx, x - 6, y - 9, 12, 9, 2.8, "#bf643e", "#794634");
  rounded(ctx, x - 7, y - 10, 14, 3, 1, "#ec9860", "#794634");
  paw(ctx, x, y - 4, 4.5, "#ffe7ab");
}

export function studioDecor(ctx: Context, layout: OfficeLayout, day: boolean, dark: boolean): void {
  const work = layout.rooms[0]!;
  const bedroom = layout.rooms[2]!;
  const lobby = layout.rooms[1]!;
  for (const room of [work, bedroom]) {
    panorama(ctx, room.x + room.width / 2 - 33, room.y + 5, 66, day, dark);
    pendant(ctx, room.x + room.width - 45, room.y);
    tree(ctx, room.x + room.width - 17, room.y + 39);
  }
  pendant(ctx, bedroom.x + 44, bedroom.y);
  tree(ctx, bedroom.x + 16, bedroom.y + 39);
  tree(ctx, lobby.x + 13, lobby.y + 39);
  if (layout.lead) {
    for (const offset of [-52, 52]) tree(ctx, layout.lead.x + 20 + offset, layout.lead.y + 38);
  }
}
