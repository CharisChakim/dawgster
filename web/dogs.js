// Karakter anjing, digambar dari bagian-bagian: menambah ras berarti menambah satu baris di BREEDS.
// Semua nilai di sini konstanta milik sendiri; yang datang dari server hanya dipakai sebagai kunci.

const BREEDS = {
  shiba: { fur: "#f2994a", muzzle: "#fff3e6", ear: "pointy", earFill: "#d9772b" },
  pug: { fur: "#e8cfa8", muzzle: "#5b4038", ear: "floppy", earFill: "#5b4038" },
  husky: { fur: "#8e99a8", muzzle: "#ffffff", ear: "pointy", earFill: "#5e6878" },
  lab: { fur: "#f4c95d", muzzle: "#fde9b3", ear: "floppy", earFill: "#d9a93a" },
  dalmatian: { fur: "#ffffff", muzzle: "#ffffff", ear: "floppy", earFill: "#2b2230", spots: true },
};

const COLLARS = ["#ff0045", "#00a952", "#2d0090", "#ff2bbc", "#a903b7"];
const INK = "#2b1b2e";

export const breeds = Object.keys(BREEDS);

function hash(text) {
  let value = 0;
  for (const char of text) value = (value * 31 + char.codePointAt(0)) >>> 0;
  return value;
}

/** SVG untuk satu agen: rasnya dari config bila dikenal, selain itu ditentukan oleh id-nya. */
export function dogSvg(agent, size = 44) {
  const seed = hash(agent.id);
  const breed = BREEDS[agent.dog] ?? BREEDS[breeds[seed % breeds.length]];
  const collar = COLLARS[(seed >>> 3) % COLLARS.length];
  const ears =
    breed.ear === "pointy"
      ? `<path d="M11 28 15 5 31 17Z" fill="${breed.earFill}"/><path d="M53 28 49 5 33 17Z" fill="${breed.earFill}"/>`
      : `<ellipse cx="11" cy="31" rx="8" ry="15" transform="rotate(12 11 31)" fill="${breed.earFill}"/>` +
        `<ellipse cx="53" cy="31" rx="8" ry="15" transform="rotate(-12 53 31)" fill="${breed.earFill}"/>`;
  const spots = breed.spots
    ? `<circle cx="19" cy="22" r="3.5" fill="${INK}"/><circle cx="46" cy="26" r="2.5" fill="${INK}"/><circle cx="40" cy="18" r="2" fill="${INK}"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-hidden="true">
    ${ears}
    <ellipse cx="32" cy="33" rx="22" ry="20" fill="${breed.fur}" stroke="${INK}" stroke-opacity=".12"/>
    ${spots}
    <path d="M14 49Q32 61 50 49L50 54Q32 66 14 54Z" fill="${collar}"/>
    <ellipse cx="32" cy="41" rx="12" ry="9" fill="${breed.muzzle}"/>
    <circle cx="23" cy="30" r="3" fill="${INK}"/><circle cx="41" cy="30" r="3" fill="${INK}"/>
    <circle cx="24" cy="29" r="1" fill="#fff"/><circle cx="42" cy="29" r="1" fill="#fff"/>
    <path d="M28.5 45q3.5 7 7 0Z" fill="#ff6b8a"/>
    <path d="M32 40v4m0 0q-4 4-8 1m8-1q4 4 8 1" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-opacity=".75"/>
    <ellipse cx="32" cy="38" rx="4" ry="3" fill="${INK}"/>
  </svg>`;
}
