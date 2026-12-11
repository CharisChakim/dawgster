/**
 * The Office's smaller props, as pixel maps (0.8.1): symbols, one palette. What a cat sits behind or
 * lies under is split into a back, drawn before the cat, and a front, drawn after it — a laptop's lid over the chest of
 * a cat at work, a sofa's seat over its legs, a blanket up to its chin.
 *
 * Symbols: `.` nothing · `o` outline · `D` `d` `x` wood, its front, its shadow · `L` `l` a laptop's lid and its edge ·
 * `N` a paw print on it · `C` `c` a cushion, in shade · `R` the sofa's frame · `G` `g` leaves · `P` `p` a pot ·
 * `I` `i` a pillow · `Q` `q` a blanket · `H` a headboard · `Y` `y` books · `K` `k` a machine's body · `S` its
 * screen · `W` a cup.
 */

/** A desk chair's back, 18×12, behind whoever sits at the desk — and what an empty desk shows it is a desk to work at. */
export const CHAIR = [
  "..oooooooooooooo..",
  ".oKKKKKKKKKKKKKKo.",
  "oKKkKKKKKKKKKKkKKo",
  "oKKKKKKKKKKKKKKKKo",
  "oKKKKKKKKKKKKKKKKo",
  "oKKKKKKKKKKKKKKKKo",
  "oKKKKKKKKKKKKKKKKo",
  "oKKkKKKKKKKKKKkKKo",
  ".oKKKKKKKKKKKKKKo.",
  "..oooooooooooooo..",
  ".......okko.......",
  ".......okko.......",
];

/** A coffee machine on its stand, 12×18: a screen, a cup under the spout. */
export const COFFEE = [
  "oooooooooooo",
  "oKKKKKKKKKKo",
  "oKkkkkkkkkKo",
  "oKkSSSSSSkKo",
  "oKkSSSSSSkKo",
  "oKkkkkkkkkKo",
  "oKKKKKKKKKKo",
  "oKKooooooKKo",
  "oKKo....oKKo",
  "oKKo.WW.oKKo",
  "oKKo.WW.oKKo",
  "oKKooooooKKo",
  "oKKKKKKKKKKo",
  "oooooooooooo",
  ".oDDDDDDDDo.",
  ".oddddddddo.",
  ".oxo....oxo.",
  ".ooo....ooo.",
];

/** A potted plant, 14×22. */
export const PLANT = [
  ".....oo.......",
  "....oGGo..oo..",
  "..ooGgGo.oGGo.",
  ".oGGgGGGoGgGo.",
  "oGgGGoGGGGGo..",
  "oGGGGGoGgGGoo.",
  ".oGgGGGGGGGgGo",
  "..oGGGgGGGGGGo",
  ".oGGGGGGgGGoo.",
  "oGgGGGGGGGGGo.",
  "oGGGGgGGGGgGo.",
  ".ooGGGGGGGGo..",
  "...ooooooooo..",
  "..oPPPPPPPPPo.",
  "..oPPPPPPPPPo.",
  "..opPPPPPPPpo.",
  "...oPPPPPPPo..",
  "...opPPPPPpo..",
  "...oPPPPPPPo..",
  "....oppppo....",
  "....oooooo....",
  "..............",
];

/** A bookshelf against a wall, 24×30. */
export const SHELF = [
  "oooooooooooooooooooooooo",
  "oDDDDDDDDDDDDDDDDDDDDDDo",
  "oDooooooooooooooooooooDo",
  "oDoYyoYYoyYoYoYYyoxxxoDo",
  "oDoYyoYYoyYoYoYYyoxxxoDo",
  "oDoYyoYYoyYoYoYYyoxxxoDo",
  "oDoYyoYYoyYoYoYYyoxxxoDo",
  "oDooooooooooooooooooooDo",
  "oDDDDDDDDDDDDDDDDDDDDDDo",
  "oDooooooooooooooooooooDo",
  "oDoxxxoyYoYYoYyoYoyYYoDo",
  "oDoxxxoyYoYYoYyoYoyYYoDo",
  "oDoxxxoyYoYYoYyoYoyYYoDo",
  "oDoxxxoyYoYYoYyoYoyYYoDo",
  "oDooooooooooooooooooooDo",
  "oDDDDDDDDDDDDDDDDDDDDDDo",
  "oxxxxxxxxxxxxxxxxxxxxxxo",
  "oooooooooooooooooooooooo",
];

export const FURNITURE_PALETTE: Record<string, string> = {
  o: "#1e1b24",
  D: "#c79a6b",
  d: "#a87b50",
  x: "#7c5634",
  L: "#d7dbe2",
  l: "#a9b0bb",
  N: "#945a28",
  C: "#8fb59a",
  c: "#6a8e75",
  R: "#5f7f69",
  G: "#6fbf62",
  g: "#47924a",
  P: "#d9875f",
  p: "#b2643f",
  I: "#ffffff",
  i: "#dfe3ea",
  Q: "#79b6ff",
  q: "#4f8fe0",
  H: "#a87b50",
  Y: "#f6b48f",
  y: "#b7a3e0",
  K: "#4a505e",
  k: "#343843",
  S: "#79b6ff",
  W: "#ffffff",
};
