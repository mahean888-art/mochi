// Mochi engine: genome, rendering, preference models and the run loop.
// A run is one player answering one question. The loop is MAP-Elites with duels:
//   1. Explore. The shelf starts with one random machine per cubby, and each is shown once.
//   2. Refine.  Each generation draws parents from the shelf, builds new machines by
//               crossover and mutation, and tests each one in a duel. The stronger machine
//               in each cubby holds it. Mutation gets smaller every generation.
//   3. Final.   The strongest unbeaten machine meets its rivals, and close variants built from
//               it, until one machine wins three duels in a row.
//   4. Spotlight. The player is asked "Is this the one?" and the run ends on yes.
// Pure functions over a plain JSON state, so the same code runs in the browser game and in
// Node (tests and sim/simulate.mjs). No DOM access in this file.

export const ENGINE_VERSION = "2.3.0";

// ---------------------------------------------------------------- random numbers
// mulberry32: small, fast, deterministic 32-bit generator.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// FNV-1a hash of any list of values, used to derive one independent seed per decision.
export function hashSeed(...parts) {
  let h = 0x811c9dc5;
  const s = parts.join("|");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function rngFor(...parts) {
  return mulberry32(hashSeed(...parts));
}

export function normal(rng) {
  // Box-Muller transform.
  let u = 0;
  while (u === 0) u = rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- genome
// Every gene is stored on [0, 1] and mapped to a drawing range at render time.
export const GENES = [
  { key: "headWidth", label: "Head width", group: "head", min: 0.72, max: 1.15, desc: "Width of the head" },
  { key: "headHeight", label: "Head height", group: "head", min: 0.72, max: 1.08, desc: "Height of the head" },
  { key: "headRoundness", label: "Head roundness", group: "head", min: 0.15, max: 1.0, desc: "Corner rounding, from boxy to fully round" },
  { key: "earShape", label: "Ear shape", group: "ears", min: 0, max: 1, desc: "Pointed animal ears (0) to rounded machine panels (1)" },
  { key: "earSize", label: "Ear size", group: "ears", min: 0.45, max: 1.2, desc: "Length of the ears" },
  { key: "earSpread", label: "Ear spread", group: "ears", min: -0.15, max: 0.35, desc: "How far the ears tilt outward" },
  { key: "eyeSize", label: "Eye size", group: "eyes", min: 5, max: 17, desc: "Radius of each eye" },
  { key: "eyeSpacing", label: "Eye spacing", group: "eyes", min: 17, max: 33, desc: "Distance from the centre line to each eye" },
  { key: "eyeHeight", label: "Eye height", group: "eyes", min: -14, max: 12, desc: "Eye position, from high on the face (0) to low (1)" },
  { key: "eyeShine", label: "Eye shine", group: "eyes", min: 0, max: 1, desc: "Size of the highlight in each eye" },
  { key: "mouth", label: "Mouth", group: "face", min: 0, max: 1, desc: "No mouth below 0.2, then an increasingly curved smile" },
  { key: "mouthWidth", label: "Mouth width", group: "face", min: 6, max: 22, desc: "Width of the mouth" },
  { key: "blush", label: "Blush", group: "face", min: 0, max: 1, desc: "Strength of the cheek blush" },
  { key: "bodySize", label: "Body size", group: "body", min: 0.62, max: 1.18, desc: "Body size relative to the head" },
  { key: "limbLength", label: "Leg length", group: "body", min: 0, max: 1, desc: "Stubby feet (0) to visible legs (1)" },
  { key: "antenna", label: "Antenna", group: "machine", min: 0, max: 1, desc: "No antenna below 0.3, then a longer antenna" },
  { key: "facePlate", label: "Face plate", group: "machine", min: 0, max: 1, desc: "Size of the light visor around the face" },
  { key: "hue", label: "Hue", group: "colour", min: 8, max: 318, desc: "Body hue in degrees: red-orange (0) through yellow, green and blue to magenta (1)" },
  { key: "saturation", label: "Saturation", group: "colour", min: 0.14, max: 0.6, desc: "Colour intensity" },
  { key: "lightness", label: "Lightness", group: "colour", min: 0.36, max: 0.7, desc: "Colour lightness" },
  { key: "pupilSize", label: "Pupil size", group: "eyes", min: 0, max: 1, desc: "A wide coloured iris with a small pupil (0) to an almost fully dark eye (1)" },
  { key: "eyelid", label: "Eyelids", group: "eyes", min: 0, max: 1, desc: "No lids below 0.12, then lids that close further over the eyes" },
  { key: "armLength", label: "Arm length", group: "body", min: 0, max: 1, desc: "No arms below 0.2, then longer arms" },
  { key: "chestPanel", label: "Chest panel", group: "body", min: 0, max: 1, desc: "Size of the light panel on the body" },
  { key: "chestLight", label: "Chest light", group: "machine", min: 0, max: 1, desc: "No light below 0.25, then a larger and brighter indicator light" },
  { key: "gloss", label: "Gloss", group: "machine", min: 0, max: 1, desc: "Matte shell (0) to glossy shell with strong highlights (1)" },
  { key: "screenFace", label: "Screen face", group: "machine", min: 0, max: 1, desc: "Light visor below 0.5, dark screen with lit eyes from 0.5" },
  { key: "seams", label: "Panel seams", group: "machine", min: 0, max: 1, desc: "No seams below 0.25, then more visible seams and bolts" },
];
export const D = GENES.length; // 28
export const GENE_INDEX = Object.fromEntries(GENES.map((g, i) => [g.key, i]));

export function decode(genes) {
  const o = {};
  GENES.forEach((g, i) => (o[g.key] = lerp(g.min, g.max, genes[i])));
  o._raw = genes;
  return o;
}

export function randomGenome(rng) {
  return Array.from({ length: D }, () => rng());
}

// ---------------------------------------------------------------- rendering
function hsl(h, s, l) {
  return `hsl(${(((h % 360) + 360) % 360).toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%)`;
}
const f1 = (x) => Math.round(x * 10) / 10;

// Draw a machine as an SVG string from its genome alone. Same genome, same picture.
// Every colour comes from the three colour genes; the accent (antenna tip, irises, chest light)
// is a fixed 165 degrees around the colour wheel from the body, so it adds no free parameter.
export function renderSVG(genes, { size = 200, title = "" } = {}) {
  const p = decode(genes);
  const g = genes;
  const G = GENE_INDEX;
  const uid = "m" + hashSeed(genes.join(",")).toString(36);
  const gloss = g[G.gloss];
  const spread = 0.05 + 0.1 * gloss;
  const body = hsl(p.hue, p.saturation, p.lightness);
  const bodyHi = hsl(p.hue, p.saturation * 0.92, Math.min(0.9, p.lightness + spread + 0.03));
  const bodyLo = hsl(p.hue, p.saturation, Math.max(0.16, p.lightness - spread - 0.06));
  const bodyDark = hsl(p.hue, p.saturation, Math.max(0.14, p.lightness - 0.2));
  const accent = hsl(p.hue + 165, 0.74, 0.6);
  const accentHi = hsl(p.hue + 165, 0.92, 0.82);
  const fp = g[G.facePlate];
  const hasPlate = fp > 0.08;
  const screen = g[G.screenFace];
  const dark = hasPlate && screen >= 0.5; // a dark screen with lit eyes instead of a light visor
  const plateHi = dark ? hsl(p.hue + 20, 0.22, lerp(0.3, 0.2, (screen - 0.5) * 2)) : hsl(p.hue, Math.min(0.35, p.saturation * 0.5), lerp(0.96, 0.9, screen * 2));
  const plateLo = dark ? hsl(p.hue + 20, 0.26, lerp(0.2, 0.1, (screen - 0.5) * 2)) : hsl(p.hue, Math.min(0.35, p.saturation * 0.5), lerp(0.9, 0.8, screen * 2));
  const panel = hsl(p.hue, Math.min(0.35, p.saturation * 0.5), 0.93);
  const ink = dark ? "#0B1418" : "#231C1A";
  const line = dark ? accentHi : "#231C1A";
  const blushCol = `rgba(236,128,116,${(0.12 + 0.62 * g[G.blush]).toFixed(3)})`;
  const cx = 100;
  const fill = `url(#${uid}b)`;

  // Head geometry.
  const hw = 62 * p.headWidth;
  const hh = 50 * p.headHeight;
  const hcy = 92;
  const rx = Math.max(6, p.headRoundness * Math.min(hw, hh));
  const headTop = hcy - hh;

  // Body and legs.
  const bw = 48 * p.bodySize;
  const bh = 31 * p.bodySize;
  const legLen = 4 + 18 * p.limbLength;
  const footY = Math.min(184, hcy + hh + 2 + bh * 1.2 + legLen);
  const bcy = footY - legLen - bh * 0.55;

  const parts = [];
  if (title) parts.push(`<title>${title}</title>`);
  parts.push(
    `<defs><linearGradient id="${uid}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bodyHi}"/><stop offset=".55" stop-color="${body}"/><stop offset="1" stop-color="${bodyLo}"/></linearGradient>` +
      `<linearGradient id="${uid}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${plateHi}"/><stop offset="1" stop-color="${plateLo}"/></linearGradient></defs>`,
  );

  // Ground shadow.
  parts.push(`<ellipse cx="${cx}" cy="${f1(footY + 8)}" rx="${f1(Math.max(bw, 30) + 10)}" ry="5" fill="#1B1330" opacity=".13"/>`);

  // Antenna.
  if (g[G.antenna] >= 0.3) {
    const len = Math.min(headTop - 14, 8 + 30 * ((g[G.antenna] - 0.3) / 0.7));
    const ty = headTop - len - 3;
    parts.push(`<path d="M${cx} ${f1(headTop + 4)} L${cx} ${f1(headTop - len)}" stroke="${bodyDark}" stroke-width="5" stroke-linecap="round"/>`);
    parts.push(`<circle cx="${cx}" cy="${f1(ty)}" r="10" fill="${accent}" opacity=".22"/><circle cx="${cx}" cy="${f1(ty)}" r="6.5" fill="${accent}"/><circle cx="${cx - 2}" cy="${f1(ty - 2)}" r="2" fill="#fff" opacity=".75"/>`);
  }

  // Ears: blend from a pointed triangle to a rounded panel.
  const es = p.earSize;
  const tilt = p.earSpread;
  const earShape = g[G.earShape];
  for (const side of [-1, 1]) {
    const baseX = cx + side * hw * 0.62;
    const baseY = headTop + hh * 0.45;
    if (earShape < 0.5) {
      const tipX = baseX + side * (tilt * 40 + 4);
      const tipY = headTop - 30 * es;
      const innerX = cx + side * hw * 0.12;
      const t = earShape * 2; // 0..1 softening of the tip
      const ctrl = `${f1(lerp(tipX, (baseX + innerX) / 2, t * 0.35))} ${f1(lerp(tipY, (baseY + tipY) / 2, t * 0.35))}`;
      parts.push(`<path d="M${f1(baseX + side * 6)} ${f1(baseY)} Q${ctrl} ${f1(tipX)} ${f1(tipY)} Q${ctrl} ${f1(innerX)} ${f1(headTop + 6)} Z" fill="${body}" stroke="${body}" stroke-width="${f1(2 + 10 * t)}" stroke-linejoin="round"/>`);
      parts.push(`<path d="M${f1(lerp(baseX, innerX, 0.2))} ${f1(baseY - 8)} L${f1(lerp(tipX, innerX, 0.18))} ${f1(lerp(tipY, baseY, 0.25))} L${f1(lerp(innerX, baseX, 0.15))} ${f1(headTop + 10)} Z" fill="${panel}" opacity="${(0.8 - t * 0.5).toFixed(2)}"/>`);
    } else {
      const pw = 22 * es + 6;
      const ph = 46 * es + 10;
      const px = cx + side * (hw + 2 + tilt * 18) - pw / 2;
      const py = hcy - ph / 2 - 6;
      const r = lerp(4, pw / 2, (earShape - 0.5) * 2);
      parts.push(`<rect x="${f1(px)}" y="${f1(py)}" width="${f1(pw)}" height="${f1(ph)}" rx="${f1(r)}" fill="${fill}"/>`);
      parts.push(`<rect x="${f1(px + pw * 0.3)}" y="${f1(py + ph * 0.2)}" width="${f1(pw * 0.4)}" height="${f1(ph * 0.6)}" rx="${f1(Math.min(r, pw * 0.2))}" fill="${bodyDark}" opacity=".28"/>`);
    }
  }

  // Arms: none below 0.2, then longer.
  const arm = g[G.armLength];
  if (arm >= 0.2) {
    const len = 8 + 26 * ((arm - 0.2) / 0.8);
    for (const side of [-1, 1]) {
      const sx = cx + side * bw * 0.8;
      const sy = bcy - bh * 0.3;
      const hx = sx + side * (7 + len * 0.5);
      const hy = Math.min(footY - 2, sy + len * 0.8);
      parts.push(`<path d="M${f1(sx)} ${f1(sy)} Q${f1(sx + side * (len * 0.55 + 6))} ${f1(sy + 2)} ${f1(hx)} ${f1(hy)}" stroke="${bodyLo}" stroke-width="9" fill="none" stroke-linecap="round"/>`);
      parts.push(`<circle cx="${f1(hx)}" cy="${f1(hy)}" r="6.8" fill="${fill}"/>`);
    }
  }

  // Legs and feet.
  for (const side of [-1, 1]) {
    const fx = cx + side * bw * 0.5;
    if (legLen > 7) parts.push(`<rect x="${f1(fx - 6)}" y="${f1(footY - legLen)}" width="12" height="${f1(legLen)}" rx="6" fill="${bodyDark}"/>`);
    parts.push(`<ellipse cx="${f1(fx)}" cy="${f1(footY)}" rx="15" ry="8" fill="${fill}"/>`);
  }

  // Body, chest panel and chest light.
  parts.push(`<ellipse cx="${cx}" cy="${f1(bcy)}" rx="${f1(bw)}" ry="${f1(bh)}" fill="${fill}"/>`);
  const cp = g[G.chestPanel];
  parts.push(`<ellipse cx="${cx}" cy="${f1(bcy + bh * 0.2)}" rx="${f1(bw * lerp(0.3, 0.72, cp))}" ry="${f1(bh * lerp(0.28, 0.62, cp))}" fill="${panel}" opacity=".88"/>`);
  const seams = g[G.seams];
  const seamOp = seams >= 0.25 ? (0.14 + 0.5 * ((seams - 0.25) / 0.75)).toFixed(2) : null;
  if (seamOp) {
    parts.push(`<path d="M${f1(cx - bw * 0.93)} ${f1(bcy - bh * 0.28)} Q${cx} ${f1(bcy - bh * 0.02)} ${f1(cx + bw * 0.93)} ${f1(bcy - bh * 0.28)}" stroke="${bodyDark}" stroke-width="1.6" fill="none" opacity="${seamOp}"/>`);
    for (const side of [-1, 1]) parts.push(`<circle cx="${f1(cx + side * bw * 0.72)}" cy="${f1(bcy + bh * 0.3)}" r="2.2" fill="${bodyDark}" opacity="${seamOp}"/>`);
  }
  const cl = g[G.chestLight];
  if (cl >= 0.25) {
    const t = (cl - 0.25) / 0.75;
    const r = 2 + 2.6 * t;
    const y = bcy - bh * 0.42;
    parts.push(`<circle cx="${cx}" cy="${f1(y)}" r="${f1(r * 2.2)}" fill="${accent}" opacity="${(0.14 + 0.2 * t).toFixed(2)}"/><circle cx="${cx}" cy="${f1(y)}" r="${f1(r)}" fill="${accentHi}"/>`);
  }
  parts.push(`<ellipse cx="${f1(cx - bw * 0.42)}" cy="${f1(bcy - bh * 0.45)}" rx="${f1(bw * 0.28)}" ry="${f1(bh * 0.16)}" fill="#fff" opacity="${(0.04 + 0.26 * gloss).toFixed(2)}" transform="rotate(-20 ${f1(cx - bw * 0.42)} ${f1(bcy - bh * 0.45)})"/>`);

  // Head.
  parts.push(`<rect x="${f1(cx - hw)}" y="${f1(hcy - hh)}" width="${f1(hw * 2)}" height="${f1(hh * 2)}" rx="${f1(rx)}" fill="${fill}"/>`);
  if (seamOp) {
    parts.push(`<path d="M${f1(cx - hw + 3)} ${f1(hcy + hh * 0.62)} H${f1(cx + hw - 3)}" stroke="${bodyDark}" stroke-width="1.6" opacity="${seamOp}"/>`);
    for (const side of [-1, 1]) parts.push(`<circle cx="${f1(cx + side * (hw - Math.max(7, rx * 0.35)))}" cy="${f1(hcy + hh * 0.8)}" r="2.2" fill="${bodyDark}" opacity="${seamOp}"/>`);
  }
  parts.push(`<ellipse cx="${f1(cx - hw * 0.4)}" cy="${f1(headTop + hh * 0.3)}" rx="${f1(hw * 0.4)}" ry="${f1(hh * 0.16)}" fill="#fff" opacity="${(0.05 + 0.33 * gloss).toFixed(2)}" transform="rotate(-16 ${f1(cx - hw * 0.4)} ${f1(headTop + hh * 0.3)})"/>`);

  // Face plate: a light visor, or a dark screen when the screen gene is 0.5 or more.
  if (hasPlate) {
    const fw = hw * lerp(0.45, 0.82, fp);
    const fh = hh * lerp(0.4, 0.78, fp);
    const frx = Math.min(fw, fh) * lerp(0.4, 1, p.headRoundness);
    parts.push(`<rect x="${f1(cx - fw)}" y="${f1(hcy + 4 - fh)}" width="${f1(fw * 2)}" height="${f1(fh * 2)}" rx="${f1(frx)}" fill="url(#${uid}p)"/>`);
    if (dark) parts.push(`<rect x="${f1(cx - fw + 3)}" y="${f1(hcy + 7 - fh)}" width="${f1(fw * 2 - 6)}" height="${f1(fh * 2 - 6)}" rx="${f1(Math.max(2, frx - 3))}" fill="none" stroke="${accent}" stroke-width="1.2" opacity=".35"/>`);
  }

  // Eyes: an iris in the accent colour, a pupil that grows with the pupil gene, and lids.
  const er = p.eyeSize;
  const ery = er * 1.08;
  const ex = Math.min(p.eyeSpacing, hw - er - 4);
  const ey = hcy + p.eyeHeight;
  const shine = g[G.eyeShine];
  const pupil = dark ? 0.24 + 0.44 * g[G.pupilSize] : 0.42 + 0.56 * g[G.pupilSize];
  const lid = g[G.eyelid];
  const iris = dark ? accentHi : hsl(p.hue + 165, 0.46, 0.4);
  const lidFill = dark ? plateLo : hasPlate ? plateLo : bodyLo;
  for (const side of [-1, 1]) {
    const x = cx + side * ex;
    if (dark) parts.push(`<ellipse cx="${f1(x)}" cy="${f1(ey)}" rx="${f1(er * 1.45)}" ry="${f1(ery * 1.45)}" fill="${accent}" opacity=".2"/>`);
    parts.push(`<ellipse cx="${f1(x)}" cy="${f1(ey)}" rx="${f1(er)}" ry="${f1(ery)}" fill="${iris}"${dark ? "" : ` stroke="${ink}" stroke-width="2"`}/>`);
    parts.push(`<ellipse cx="${f1(x)}" cy="${f1(ey)}" rx="${f1(er * pupil)}" ry="${f1(ery * pupil)}" fill="${ink}"/>`);
    if (shine > 0.05) {
      parts.push(`<circle cx="${f1(x + er * 0.35)}" cy="${f1(ey - er * 0.4)}" r="${f1((0.12 + 0.28 * shine) * er + 0.6)}" fill="#FFFDFA"/>`);
      parts.push(`<circle cx="${f1(x - er * 0.3)}" cy="${f1(ey + er * 0.35)}" r="${f1((0.05 + 0.1 * shine) * er)}" fill="#FFFDFA" opacity=".8"/>`);
    }
    if (lid > 0.12) {
      const y0 = ey - ery + 2 * ery * (lid * 0.52);
      const dx = (er + 1.5) * Math.sqrt(Math.max(0, 1 - ((y0 - ey) / (ery + 1.5)) ** 2));
      parts.push(`<path d="M${f1(x - dx)} ${f1(y0)} A${f1(er + 1.5)} ${f1(ery + 1.5)} 0 0 1 ${f1(x + dx)} ${f1(y0)} Z" fill="${lidFill}"/>`);
      parts.push(`<path d="M${f1(x - dx)} ${f1(y0)} H${f1(x + dx)}" stroke="${line}" stroke-width="2" stroke-linecap="round"/>`);
    }
  }

  // Cheeks.
  const cheekY = ey + er + 6;
  for (const side of [-1, 1]) {
    parts.push(`<ellipse cx="${f1(cx + side * (ex + er * 0.6 + 4))}" cy="${f1(cheekY)}" rx="10" ry="6" fill="${blushCol}"/>`);
  }

  // Mouth.
  const m = g[G.mouth];
  if (m >= 0.2) {
    const curve = 1 + 9 * ((m - 0.2) / 0.8);
    const mw = p.mouthWidth / 2;
    const my = Math.min(hcy + hh - 8, ey + er + 9);
    parts.push(`<path d="M${f1(cx - mw)} ${f1(my)} Q${cx} ${f1(my + curve)} ${f1(cx + mw)} ${f1(my)}" stroke="${line}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${size}" height="${size}" role="img"${title ? ` aria-label="${title}"` : ""}>${parts.join("")}</svg>`;
}

// ---------------------------------------------------------------- descriptors for MAP-Elites
// Two behaviour descriptors on [0, 1]. They define the shelf: a 5 by 5 grid of cubbies.
//   babyness: large low eyes, a round head and a small body (Lorenz's baby schema)
//   machineness: antenna, face plate, panel ears, a dark screen face and panel seams
export function descriptors(genes) {
  const G = GENE_INDEX;
  const babyness = (genes[G.eyeSize] + genes[G.eyeHeight] + genes[G.headRoundness] + (1 - genes[G.bodySize])) / 4;
  const machineness = (genes[G.antenna] + genes[G.facePlate] + genes[G.earShape] + genes[G.screenFace] + genes[G.seams]) / 5;
  return [babyness, machineness];
}

// Cubby edges are the 20th, 40th, 60th and 80th percentiles of each descriptor for a uniformly
// random genome (the mean of four and of five uniform genes), so a random machine is equally
// likely to land in any of the 25 cubbies.
export const GRID = 5;
export const CELL_EDGES = [
  [0.3747, 0.4621, 0.5379, 0.6253],
  [0.3887, 0.4663, 0.5337, 0.6113],
];
export function cellOf(genes) {
  const d = descriptors(genes);
  const bin = (v, edges) => edges.filter((e) => v >= e).length;
  return `${bin(d[0], CELL_EDGES[0])},${bin(d[1], CELL_EDGES[1])}`;
}

// ---------------------------------------------------------------- creature-level Bradley-Terry
// Minorisation-maximisation (Hunter, 2004) with a weak prior: every item gets one virtual
// win and one virtual loss against a reference item of strength 1, so scores stay finite.
// picks: [{winner, loser}]. Returns {id: log strength}. Cost O(iterations * picks).
export function fitItemBT(items, picks, { iterations = 200, tol = 1e-9 } = {}) {
  const ids = [...items];
  const idx = new Map(ids.map((id, i) => [id, i]));
  const n = ids.length;
  const wins = new Float64Array(n).fill(1); // prior virtual win
  const pairs = [];
  for (const p of picks) {
    const w = idx.get(p.winner);
    const l = idx.get(p.loser);
    if (w === undefined || l === undefined) continue;
    wins[w] += 1;
    pairs.push([w, l]);
  }
  let s = new Float64Array(n).fill(1);
  for (let it = 0; it < iterations; it++) {
    const denom = new Float64Array(n);
    for (const [a, b] of pairs) {
      const inv = 1 / (s[a] + s[b]);
      denom[a] += inv;
      denom[b] += inv;
    }
    // Prior comparisons against the reference item of strength 1 (two per item).
    const next = new Float64Array(n);
    let change = 0;
    let logSum = 0;
    for (let i = 0; i < n; i++) {
      next[i] = wins[i] / (denom[i] + 2 / (s[i] + 1));
      logSum += Math.log(next[i]);
    }
    const gm = Math.exp(logSum / n);
    for (let i = 0; i < n; i++) {
      next[i] /= gm;
      change = Math.max(change, Math.abs(Math.log(next[i]) - Math.log(s[i])));
    }
    s = next;
    if (change < tol) break;
  }
  const out = {};
  ids.forEach((id, i) => (out[id] = Math.log(s[i])));
  return out;
}

// ---------------------------------------------------------------- feature-level Bradley-Terry
// P(left chosen) = sigmoid(b + w . (x_left - x_right)), with x = genes - 0.5.
// This is a Bradley-Terry model whose strengths are built from features, fitted as an
// L2-regularised logistic regression by Newton's method. b captures any left/right bias.
// rows: [{xl: genes, xr: genes, y: 1 if left chosen else 0}]. Cost per iteration O(m d^2 + d^3).
export const sigmoid = (z) => 1 / (1 + Math.exp(-z));

export function designRow(xl, xr) {
  const z = new Float64Array(D + 1);
  z[0] = 1;
  for (let k = 0; k < D; k++) z[k + 1] = xl[k] - xr[k];
  return z;
}

function solve(A, b) {
  // Gaussian elimination with partial pivoting; A is small (21 x 21).
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let acc = M[r][n];
    for (let k = r + 1; k < n; k++) acc -= M[r][k] * x[k];
    x[r] = acc / M[r][r];
  }
  return x;
}

export function fitFeatureBT(rows, { lambda = 1.0, iterations = 50, tol = 1e-8 } = {}) {
  const P = D + 1;
  let w = new Array(P).fill(0);
  const Z = rows.map((r) => designRow(r.xl, r.xr));
  const y = rows.map((r) => r.y);
  for (let it = 0; it < iterations; it++) {
    const H = Array.from({ length: P }, () => new Array(P).fill(0));
    const grad = new Array(P).fill(0);
    for (let i = 0; i < Z.length; i++) {
      const z = Z[i];
      let eta = 0;
      for (let k = 0; k < P; k++) eta += w[k] * z[k];
      const p = sigmoid(eta);
      const r = y[i] - p;
      const v = p * (1 - p);
      for (let a = 0; a < P; a++) {
        grad[a] += r * z[a];
        const va = v * z[a];
        for (let b = a; b < P; b++) H[a][b] += va * z[b];
      }
    }
    for (let a = 0; a < P; a++) {
      for (let b = 0; b < a; b++) H[a][b] = H[b][a];
      if (a > 0) {
        // No penalty on the side-bias intercept.
        H[a][a] += lambda;
        grad[a] -= lambda * w[a];
      }
      H[a][a] += 1e-9;
    }
    const step = solve(H, grad);
    let maxStep = 0;
    w = w.map((wk, k) => {
      maxStep = Math.max(maxStep, Math.abs(step[k]));
      return wk + step[k];
    });
    if (maxStep < tol) break;
  }
  return { bias: w[0], weights: w.slice(1) };
}

export function predictLeft(model, xl, xr) {
  let eta = model.bias;
  for (let k = 0; k < D; k++) eta += model.weights[k] * (xl[k] - xr[k]);
  return sigmoid(eta);
}

// ---------------------------------------------------------------- study configuration
// One run = one player answering one question until they settle on one machine.
export const QUESTIONS = {
  home: { id: "home", text: "Which would you rather have at home?", short: "Home" },
  trust: { id: "trust", text: "Which would you trust?", short: "Trust" },
};

export const CONFIG = {
  founders: 20, // machines on the shelf at the start, one per cubby
  exploreDuels: 10, // every founder is shown exactly once
  generationDuels: 4, // new machines built and tested in each generation
  refineGenerations: 3, // generations built before the final
  sigma: [0.16, 0.11, 0.07], // mutation standard deviation in each of those generations
  finalBuildEvery: 2, // in the final, every second challenger is newly built from the champion
  finalCross: 0.3, // share of that challenger's genes taken from the champion's strongest rival
  finalSigma: 0.05, // mutation standard deviation for challengers built during the final
  mutationRate: 0.35, // chance that each gene mutates
  selectionTemperature: 0.25, // lower = parents are drawn more strictly from the strongest elites
  holdToSettle: 3, // wins in a row before the Spotlight asks "Is this the one?"
  maxDuels: 36, // hard cap on the length of a run
};

// ---------------------------------------------------------------- run state
const roundGenes = (genes) => genes.map((v) => Math.round(clamp01(v) * 1e6) / 1e6);
const pairKey = (a, b) => (a < b ? `${a}~${b}` : `${b}~${a}`);

function makeCreature(run, gen, genes, parents) {
  const n = (run.counts[gen] = (run.counts[gen] || 0) + 1);
  const id = `G${gen}-${String(n).padStart(2, "0")}`;
  const g = roundGenes(genes);
  const c = { id, gen, genes: g, parents, cell: cellOf(g) };
  run.creatures[id] = c;
  return c;
}

function shuffled(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Start a run. The shelf is filled the way MAP-Elites starts: random machines are drawn and
// the first one to land in each empty cubby keeps it, until `founders` cubbies are filled.
export function newRun({ seed, question, id = null, participant = null }) {
  if (!QUESTIONS[question]) throw new Error(`Unknown question "${question}"`);
  const run = {
    engine: ENGINE_VERSION,
    id,
    participant,
    seed,
    question,
    config: { ...CONFIG, sigma: [...CONFIG.sigma] },
    creatures: {},
    counts: {},
    archive: {}, // cubby -> id of the strongest machine in it
    strength: {}, // id -> Bradley-Terry log strength within this run
    lost: {}, // id -> true once a machine has lost a duel; it is never shown again
    met: {}, // pair key -> true
    picks: [],
    answers: [], // answers to "Is this the one?"
    phase: "explore", // explore -> refine -> final -> spotlight -> done
    gen: 0,
    exploreQueue: [],
    pending: [], // machines of the current generation that have not been tested yet
    uses: {}, // id -> times shown in the current generation
    next: null, // the duel to show next: { left, right }
    champion: null,
    hold: 0,
    ended: null, // "confirmed" or "cap"
    final: null,
    history: [],
  };
  const rng = rngFor(seed, "founders");
  for (let guard = 0; Object.keys(run.archive).length < run.config.founders && guard < 20000; guard++) {
    const genes = roundGenes(randomGenome(rng));
    const cell = cellOf(genes);
    if (!run.archive[cell]) run.archive[cell] = makeCreature(run, 0, genes, null).id;
  }
  const order = shuffled(Object.values(run.archive).sort(), rngFor(seed, "explore"));
  for (let i = 0; i < run.config.exploreDuels; i++) run.exploreQueue.push([order[2 * i], order[2 * i + 1]]);
  scheduleNext(run);
  return run;
}

// A machine is live when it has been tested and has never lost.
export function liveIds(run) {
  const tested = new Set();
  for (const p of run.picks) {
    tested.add(p.left);
    tested.add(p.right);
  }
  return [...tested].filter((id) => !run.lost[id]);
}

const byStrength = (run) => (a, b) => run.strength[b] - run.strength[a] || (a < b ? -1 : 1);

function orient(run, a, b) {
  return rngFor(run.seed, "side", run.picks.length)() < 0.5 ? { left: a, right: b } : { left: b, right: a };
}

// Decide the next duel from the current state. Called once after every state change.
function scheduleNext(run) {
  run.next = null;
  if (run.phase === "explore") {
    const [a, b] = run.exploreQueue[run.picks.length];
    run.next = orient(run, a, b);
  } else if (run.phase === "refine") {
    // Each new machine meets a live machine: the one shown least in this generation, then the
    // strongest. A machine that was on a rig in the previous duel sits this one out when it can.
    const child = run.pending[0];
    const last = run.picks[run.picks.length - 1];
    const live = liveIds(run).filter((id) => id !== child);
    const rested = live.filter((id) => id !== last.left && id !== last.right);
    const pool = rested.length ? rested : live;
    pool.sort((a, b) => (run.uses[a] || 0) - (run.uses[b] || 0) || byStrength(run)(a, b));
    run.next = orient(run, child, pool[0]);
  } else if (run.phase === "final") {
    // The champion meets its strongest live rival. Every second challenger, and every challenger
    // once no rival is left, is newly built: mostly the champion, part its strongest rival, with
    // a small mutation.
    const rivals = liveIds(run).filter((id) => id !== run.champion && !run.met[pairKey(id, run.champion)]);
    rivals.sort(byStrength(run));
    const finalDuels = run.picks.filter((p) => p.phase === "final").length;
    let rival = rivals[0];
    if (!rival || (run.config.finalBuildEvery && finalDuels % run.config.finalBuildEvery === run.config.finalBuildEvery - 1)) {
      const rng = rngFor(run.seed, "final", run.picks.length);
      const mate = rivals[0] && run.config.finalCross ? run.creatures[rivals[0]].genes : null;
      const genes = run.creatures[run.champion].genes.map((v, k) => {
        let x = mate && rng() < run.config.finalCross ? mate[k] : v;
        if (rng() < run.config.mutationRate) x += run.config.finalSigma * normal(rng);
        return clamp01(x);
      });
      run.gen = run.config.refineGenerations + 1;
      rival = makeCreature(run, run.gen, genes, mate ? [run.champion, rivals[0]] : [run.champion]).id;
    }
    run.next = orient(run, run.champion, rival);
  }
}

function refit(run) {
  run.strength = fitItemBT(
    Object.keys(run.creatures),
    run.picks.map((p) => ({ winner: p.chosen, loser: p.chosen === p.left ? p.right : p.left })),
  );
}

// MAP-Elites placement: every tested machine competes for its cubby, and the stronger one holds it.
function rebuildArchive(run) {
  const archive = {};
  const tested = new Set();
  for (const p of run.picks) {
    tested.add(p.left);
    tested.add(p.right);
  }
  for (const id of [...tested].sort()) {
    const cell = run.creatures[id].cell;
    const cur = archive[cell];
    if (!cur || run.strength[id] > run.strength[cur]) archive[cell] = id;
  }
  run.archive = archive;
}

function weightedIndex(weights, rng) {
  let total = 0;
  for (const w of weights) total += w;
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

// One MAP-Elites generation: draw two elites from the shelf (stronger elites are more likely),
// combine them gene by gene, mutate, and queue the new machine for its test duel.
function buildGeneration(run) {
  run.gen += 1;
  const cfg = run.config;
  const sigma = cfg.sigma[Math.min(run.gen, cfg.sigma.length) - 1];
  const rng = rngFor(run.seed, "gen", run.gen);
  const elites = Object.values(run.archive).sort();
  const weights = elites.map((id) => Math.exp(run.strength[id] / cfg.selectionTemperature));
  const children = [];
  const parents = new Set();
  for (let i = 0; i < cfg.generationDuels; i++) {
    const ia = weightedIndex(weights, rng);
    const ib = weightedIndex(weights.map((w, k) => (k === ia ? 0 : w)), rng);
    const ga = run.creatures[elites[ia]].genes;
    const gb = run.creatures[elites[ib]].genes;
    const genes = ga.map((v, k) => {
      let x = rng() < 0.5 ? v : gb[k];
      if (rng() < cfg.mutationRate) x += sigma * normal(rng);
      return clamp01(x);
    });
    children.push(makeCreature(run, run.gen, genes, [elites[ia], elites[ib]]).id);
    parents.add(elites[ia]);
    parents.add(elites[ib]);
  }
  run.pending = children;
  run.uses = {};
  run.phase = "refine";
  return { type: "generation", gen: run.gen, sigma, parents: [...parents].sort(byStrength(run)), children };
}

function finish(run, how) {
  run.phase = "done";
  run.ended = how;
  run.final = run.champion;
  run.next = null;
}

// A checksum of the two machines on the bench. It is stored with every pick, so a replay can
// prove that it is showing the same two machines the player saw.
export function duelCheck(run, left, right) {
  return hashSeed(run.creatures[left].genes.join(","), run.creatures[right].genes.join(","));
}

export function nextDuel(run) {
  return run.next ? { ...run.next, phase: run.phase, gen: run.gen, n: run.picks.length + 1 } : null;
}

// Record the player's choice and advance the run. Returns the pick and, when the run moved to
// a new stage, an event the game can show: { type: "generation" | "final" | "spotlight" | "done" }.
export function recordDuel(run, { left, right, chosen, ms = null, at = null }) {
  if (!run.next) throw new Error("No duel is open");
  if (left !== run.next.left || right !== run.next.right) throw new Error(`Duel ${run.picks.length + 1} does not match the run: expected ${run.next.left} and ${run.next.right}`);
  if (chosen !== left && chosen !== right) throw new Error("The chosen machine is not in this duel");
  const loser = chosen === left ? right : left;
  const pick = { n: run.picks.length + 1, phase: run.phase, gen: run.gen, left, right, chosen, side: chosen === left ? "left" : "right", ms, at, check: duelCheck(run, left, right) };
  run.picks.push(pick);
  run.lost[loser] = true;
  run.met[pairKey(left, right)] = true;
  refit(run);
  let event = null;
  if (run.phase === "explore") {
    if (run.picks.length === run.config.exploreDuels) {
      rebuildArchive(run);
      event = buildGeneration(run);
    }
  } else if (run.phase === "refine") {
    run.uses[left] = (run.uses[left] || 0) + 1;
    run.uses[right] = (run.uses[right] || 0) + 1;
    run.pending.shift();
    if (run.pending.length === 0) {
      rebuildArchive(run);
      run.history.push({ gen: run.gen, cells: Object.keys(run.archive).length });
      if (run.gen < run.config.refineGenerations) {
        event = buildGeneration(run);
      } else {
        run.phase = "final";
        run.champion = liveIds(run).sort(byStrength(run))[0];
        run.hold = 0;
        event = { type: "final" };
      }
    }
  } else if (run.phase === "final") {
    if (chosen === run.champion) run.hold += 1;
    else {
      run.champion = chosen;
      run.hold = 1;
    }
    rebuildArchive(run);
    if (run.hold >= run.config.holdToSettle) {
      run.phase = "spotlight";
      event = { type: "spotlight", champion: run.champion };
    } else if (run.picks.length >= run.config.maxDuels) {
      finish(run, "cap");
      event = { type: "done", ended: "cap" };
    }
  }
  if (run.phase !== "spotlight" && run.phase !== "done") scheduleNext(run);
  else run.next = null;
  return { pick, event };
}

// The player's answer at the Spotlight. Yes ends the run. No sends the champion back to the
// bench to hold again, unless the run has reached its cap.
export function answerSpotlight(run, yes, at = null) {
  if (run.phase !== "spotlight") throw new Error("The Spotlight is not open");
  run.answers.push({ after: run.picks.length, yes: !!yes, at });
  if (yes) finish(run, "confirmed");
  else if (run.picks.length >= run.config.maxDuels) finish(run, "cap");
  else {
    run.phase = "final";
    run.hold = 0;
    scheduleNext(run);
  }
  return run;
}

// ---------------------------------------------------------------- replay
// A run is a deterministic function of its seed, its question, its ordered picks and its
// Spotlight answers. Replaying them rebuilds every machine, cubby and decision exactly.
export function replayRun({ seed, question, id = null, participant = null }, picks, answers = []) {
  const run = newRun({ seed, question, id, participant });
  const ans = [...answers].sort((a, b) => a.after - b.after);
  const applyAnswers = () => {
    while (run.phase === "spotlight" && ans.length && ans[0].after === run.picks.length) {
      const a = ans.shift();
      answerSpotlight(run, a.yes, a.at ?? null);
    }
  };
  for (const p of [...picks].sort((a, b) => a.n - b.n)) {
    applyAnswers();
    if (run.phase === "spotlight" || run.phase === "done") throw new Error(`Pick ${p.n} comes after the run stopped`);
    if (p.gen !== undefined && p.gen !== run.gen) throw new Error(`Pick ${p.n} expected generation ${p.gen}, replay is at ${run.gen}`);
    if (!run.next || p.left !== run.next.left || p.right !== run.next.right) throw new Error(`Pick ${p.n} does not match the duel the run would show`);
    if (p.check !== undefined && p.check !== null && p.check !== duelCheck(run, p.left, p.right)) throw new Error(`Pick ${p.n} shows different machines than the log recorded`);
    recordDuel(run, p);
  }
  applyAnswers();
  if (ans.length) throw new Error("An answer does not match any Spotlight in the run");
  return run;
}

export function runFingerprint(run) {
  return hashSeed(JSON.stringify([run.phase, run.gen, run.champion, run.hold, run.ended, run.final, run.next, run.archive, Object.keys(run.creatures).length, run.picks.length]));
}

// ---------------------------------------------------------------- reading a run
// Ancestors of a machine, oldest generation first, for the family tree on its card.
export function ancestry(run, id) {
  const seen = new Set();
  const walk = (x) => {
    if (!x || seen.has(x)) return;
    seen.add(x);
    for (const p of run.creatures[x].parents || []) walk(p);
  };
  walk(id);
  return [...seen].sort((a, b) => run.creatures[a].gen - run.creatures[b].gen || (a < b ? -1 : 1));
}

// A short pronounceable name from the genome. Same machine, same name.
export function creatureName(genes) {
  const syl = ["mo", "chi", "po", "bi", "ta", "ku", "ni", "ro", "lu", "ze", "ki", "pa", "nu", "do", "ri", "so", "ha", "te", "yu", "ba", "mi", "to", "ne", "ko"];
  const rng = rngFor("name", genes.join(","));
  const n = rng() < 0.6 ? 2 : 3;
  let s = "";
  for (let i = 0; i < n; i++) s += syl[Math.floor(rng() * syl.length)];
  return s[0].toUpperCase() + s.slice(1);
}

export function serialOf(genes) {
  return "MK-" + hashSeed("serial", genes.join(",")).toString(16).toUpperCase().padStart(8, "0").slice(0, 4);
}

function colourWord(genes) {
  const d = decode(genes);
  const h = d.hue;
  const base = h < 22 ? "red" : h < 42 ? "orange" : h < 66 ? "amber" : h < 95 ? "lime" : h < 150 ? "green" : h < 190 ? "teal" : h < 255 ? "blue" : h < 290 ? "violet" : "pink";
  const tone = d.saturation < 0.27 ? "muted " : d.saturation > 0.47 ? "vivid " : "";
  const light = d.lightness < 0.45 ? "dark " : d.lightness > 0.61 ? "light " : "";
  return `${light}${tone}${base}`.trim();
}

// The machine in plain words: its colour and the features that are furthest from the middle.
export function traitWords(genes, max = 5) {
  const G = GENE_INDEX;
  const lowHigh = [
    ["eyeSize", "small eyes", "large eyes"],
    ["eyeHeight", "high-set eyes", "low-set eyes"],
    ["eyeSpacing", "close-set eyes", "wide-set eyes"],
    ["headRoundness", "boxy head", "round head"],
    ["earShape", "pointed ears", "panel ears"],
    ["earSize", "short ears", "long ears"],
    ["bodySize", "small body", "sturdy body"],
    ["limbLength", "stubby feet", "long legs"],
    ["blush", null, "rosy cheeks"],
    ["facePlate", "bare face", "large visor"],
    ["pupilSize", "bright irises", null],
    ["eyelid", null, "sleepy eyelids"],
    ["gloss", "matte shell", "glossy shell"],
    ["chestLight", null, "bright chest light"],
    ["seams", null, "visible seams"],
  ];
  const out = [];
  for (const [key, low, high] of lowHigh) {
    const v = genes[G[key]];
    if (v < 1 / 3 && low) out.push([Math.abs(v - 0.5), low]);
    if (v > 2 / 3 && high) out.push([Math.abs(v - 0.5), high]);
  }
  const m = genes[G.mouth];
  out.push([Math.abs(m - 0.5), m < 0.2 ? "no mouth" : m > 2 / 3 ? "wide smile" : "slight smile"]);
  const a = genes[G.antenna];
  out.push([Math.abs(a - 0.5), a < 0.3 ? "no antenna" : a > 2 / 3 ? "tall antenna" : "short antenna"]);
  const arm = genes[G.armLength];
  out.push([Math.abs(arm - 0.5), arm < 0.2 ? "no arms" : arm > 2 / 3 ? "long arms" : "short arms"]);
  if (genes[G.facePlate] > 0.08 && genes[G.screenFace] >= 0.5) out.push([0.3, "dark screen face"]);
  out.sort((x, y) => y[0] - x[0]);
  return [colourWord(genes), ...out.slice(0, max - 1).map((x) => x[1])];
}

export function meanGenes(list) {
  const m = new Array(D).fill(0);
  if (!list.length) return m;
  for (const g of list) for (let k = 0; k < D; k++) m[k] += g[k] / list.length;
  return m.map((v) => Math.round(v * 1e4) / 1e4);
}

// ---------------------------------------------------------------- export helpers
// Rows for the feature-level model: one per pick, genes centred at 0.5.
export function picksToRows(run) {
  return run.picks.map((p) => ({
    xl: run.creatures[p.left].genes.map((v) => v - 0.5),
    xr: run.creatures[p.right].genes.map((v) => v - 0.5),
    y: p.chosen === p.left ? 1 : 0,
    pick: p,
  }));
}

const csvCell = (v) => (v === null || v === undefined ? "" : String(v).replace(/,/g, ";"));

// One row per pick across runs. "lineage" is the question, "session" is the run and "round" is
// the pick's number within its run, which keeps the columns the analysis package reads.
export function picksCSV(runs) {
  const head = ["n", "lineage", "gen", "session", "participant", "round", "phase", "left", "right", "chosen", "side", "ms", "at"];
  const geneHead = [];
  for (const s of ["left", "right"]) for (const g of GENES) geneHead.push(`${s}_${g.key}`);
  const lines = [[...head, ...geneHead].join(",")];
  let n = 0;
  for (const run of runs) {
    for (const p of run.picks) {
      n += 1;
      const tag = (id) => `${run.id}:${id}`;
      const row = [n, run.question, p.gen, run.id, run.participant, p.n, p.phase, tag(p.left), tag(p.right), tag(p.chosen), p.side, p.ms, p.at].map(csvCell);
      for (const s of ["left", "right"]) for (const v of run.creatures[p[s]].genes) row.push(v);
      lines.push(row.join(","));
    }
  }
  return lines.join("\n");
}

export function creaturesCSV(runs) {
  const lines = [["id", "lineage", "session", "gen", "parent_a", "parent_b", "cell", "lost", "final", ...GENES.map((g) => g.key)].join(",")];
  for (const run of runs) {
    for (const c of Object.values(run.creatures)) {
      const tag = (id) => (id ? `${run.id}:${id}` : "");
      lines.push([tag(c.id), run.question, run.id, c.gen, tag(c.parents?.[0]), tag(c.parents?.[1]), `"${c.cell}"`, run.lost[c.id] ? 1 : 0, run.final === c.id ? 1 : 0, ...c.genes].join(","));
    }
  }
  return lines.join("\n");
}

// One row per run: how it ended and the machine the player settled on.
export function runsCSV(runs) {
  const lines = [["session", "participant", "lineage", "seed", "started", "picks", "generations", "ended", "confirmed", "asked", "final", "name", ...GENES.map((g) => `final_${g.key}`)].join(",")];
  for (const run of runs) {
    const f = run.final ? run.creatures[run.final] : null;
    lines.push(
      [run.id, run.participant, run.question, run.seed, run.startedAt, run.picks.length, run.gen, run.ended, run.ended === "confirmed" ? 1 : 0, run.answers.length, f ? `${run.id}:${f.id}` : "", f ? creatureName(f.genes) : "", ...(f ? f.genes : new Array(D).fill(""))]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------- the second visit (the swap)
// After their own four runs, a player judges machines they did not build. Every pair is shown
// on the same two rigs, unlabelled, under one of the two questions. Three kinds of machine:
//   final  a machine another player settled on
//   match  a random machine from the same vault locker as that final, which nobody has seen
//   model  the machine the fitted preference model designs for the question being asked
// Pair types, per question asked (j) and question the final was built for (b):
//   same   final(b = j) against its match: do settled machines win with other people?
//   cross  final(b != j) against its match: did the other quality come along unselected?
//   model  model(j) against a final(j): can the model design a machine people choose?
//   rank   final(j) against final(j): a shared ranking of the settled machines
export const SWAP = {
  perCell: 4, // same and cross pairs per question asked
  modelPairs: 2,
  rankPairs: 2,
  minFinals: 6, // other players' finals needed per question before the visit opens
  minModelPicks: 200, // picks needed per question before a model machine is built
  rated: 4, // finals rated at the end, each with its match
};

// The rating items: the warmth items of the Robotic Social Attributes Scale (Carpinella et al.,
// 2017), each from 1 (definitely not associated) to 9 (definitely associated), and one trust item.
export const RATING_ITEMS = [
  { key: "happy", label: "Happy", max: 9 },
  { key: "feeling", label: "Feeling", max: 9 },
  { key: "social", label: "Social", max: 9 },
  { key: "organic", label: "Organic", max: 9 },
  { key: "compassionate", label: "Compassionate", max: 9 },
  { key: "emotional", label: "Emotional", max: 9 },
  { key: "trust", label: "How much would you trust this machine?", max: 7 },
];

// The unselected control for a run's final machine: random machines are drawn until one lands in
// the same vault locker. It is matched on the two descriptors and untouched by anyone's picks.
export function matchFor(run) {
  const cell = run.creatures[run.final].cell;
  const rng = rngFor(run.seed, "match");
  for (let guard = 0; guard < 100000; guard++) {
    const genes = roundGenes(randomGenome(rng));
    if (cellOf(genes) === cell) return genes;
  }
  throw new Error("No match found for " + run.id);
}

// The model's own design. The fitted weights give a direction in the design space; the machine
// sits where the line from the centre along that direction meets the edge of the space, so the
// feature with the largest weight is at its limit and weak features stay near the middle.
export function modelMachine(rows, { lambda = 1 } = {}) {
  const fit = fitFeatureBT(rows, { lambda });
  const top = Math.max(...fit.weights.map(Math.abs));
  const genes = roundGenes(fit.weights.map((w) => (top > 0 ? 0.5 + (0.5 * w) / top : 0.5)));
  return { genes, weights: fit.weights.map((w) => Math.round(w * 1e4) / 1e4), bias: Math.round(fit.bias * 1e4) / 1e4, picks: rows.length };
}

// pool: other players' finished runs as { run, owner, question, genes, match }.
// usage: how often each run's final has already been shown in earlier visits, so exposure is
// spread evenly: the least-shown final is always drawn first.
function swapDrawer(seed, tag, judge, pool, usage) {
  const rng = rngFor(seed, tag);
  const mine = pool.filter((p) => p.owner !== judge);
  const jitter = new Map(mine.map((p) => [p.run, rng()]));
  const used = { ...usage };
  const draw = (question, exclude) => {
    let c = mine.filter((p) => p.question === question && !exclude.has(p.run));
    if (!c.length) c = mine.filter((p) => p.question === question);
    if (!c.length) throw new Error(`No ${question} machines from other players`);
    c.sort((a, b) => (used[a.run] || 0) - (used[b.run] || 0) || jitter.get(a.run) - jitter.get(b.run));
    used[c[0].run] = (used[c[0].run] || 0) + 1;
    exclude.add(c[0].run);
    return c[0];
  };
  return { rng, draw };
}
const asFinal = (p) => ({ kind: "final", run: p.run, owner: p.owner, built: p.question, genes: p.genes });
const asMatch = (p) => ({ kind: "match", run: p.run, owner: null, built: p.question, genes: p.match });

// Plan one player's visit: two blocks of 12 pairs, one per question, in the order given by `first`.
// Within a block no machine is shown twice while the pool allows it, the order is shuffled and
// the screen side of every pair is random.
export function buildSwap({ seed, judge, pool, usage = {}, models = {}, first = "home" }) {
  const { rng, draw } = swapDrawer(seed, "swap", judge, pool, usage);
  const questions = Object.keys(QUESTIONS);
  const order = first === "trust" ? ["trust", "home"] : ["home", "trust"];
  const duels = [];
  for (const j of order) {
    const seen = new Set();
    const block = [];
    for (const b of questions) {
      for (let i = 0; i < SWAP.perCell; i++) {
        const f = draw(b, seen);
        block.push({ type: b === j ? "same" : "cross", a: asFinal(f), b: asMatch(f) });
      }
    }
    const model = models[j] ? { kind: "model", run: null, owner: null, built: j, genes: models[j].genes } : null;
    for (let i = 0; i < SWAP.modelPairs; i++) {
      const f = draw(j, seen);
      block.push(model ? { type: "model", a: model, b: asFinal(f) } : { type: "rank", a: asFinal(f), b: asFinal(draw(j, seen)) });
    }
    for (let i = 0; i < SWAP.rankPairs; i++) block.push({ type: "rank", a: asFinal(draw(j, seen)), b: asFinal(draw(j, seen)) });
    for (const d of shuffled(block, rng)) {
      const flip = rng() < 0.5;
      duels.push({ n: duels.length + 1, question: j, type: d.type, left: flip ? d.b : d.a, right: flip ? d.a : d.b });
    }
  }
  return duels;
}

// The machines rated at the end: finals built for "home" by other players, each with its match.
export function buildRatings({ seed, judge, pool, usage = {} }) {
  const { rng, draw } = swapDrawer(seed, "ratings", judge, pool, usage);
  const seen = new Set();
  const items = [];
  for (let i = 0; i < SWAP.rated; i++) {
    const f = draw("home", seen);
    items.push(asFinal(f), asMatch(f));
  }
  return shuffled(items, rng).map((m, i) => ({ n: i + 1, ...m }));
}

// How often a run's final has been shown, and chosen, in other players' visits.
export function swapRecord(sessions, runId) {
  let shown = 0, won = 0;
  for (const s of sessions) {
    for (const p of s.picks || []) {
      const d = s.duels[p.n - 1];
      for (const side of ["left", "right"]) {
        if (d[side].kind === "final" && d[side].run === runId) {
          shown += 1;
          if (p.chosen === side) won += 1;
        }
      }
    }
  }
  return { shown, won };
}

// One row per pick of the second visit, with both machines' genes.
export function swapPicksCSV(sessions) {
  const head = ["session", "judge", "n", "question", "type", "left_kind", "left_run", "left_owner", "left_built", "right_kind", "right_run", "right_owner", "right_built", "chosen", "chosen_kind", "ms", "at"];
  const geneHead = [];
  for (const s of ["left", "right"]) for (const g of GENES) geneHead.push(`${s}_${g.key}`);
  const lines = [[...head, ...geneHead].join(",")];
  for (const s of sessions) {
    for (const p of s.picks || []) {
      const d = s.duels[p.n - 1];
      const side = (m) => [m.kind, m.run, m.owner, m.built];
      const row = [s.id, s.participant, p.n, d.question, d.type, ...side(d.left), ...side(d.right), p.chosen, d[p.chosen].kind, p.ms, p.at].map(csvCell);
      lines.push([...row, ...d.left.genes, ...d.right.genes].join(","));
    }
  }
  return lines.join("\n");
}

// One row per rated machine.
export function ratingsCSV(sessions) {
  const lines = [["session", "judge", "n", "kind", "run", "owner", "built", ...RATING_ITEMS.map((i) => i.key), "ms", "at", ...GENES.map((g) => g.key)].join(",")];
  for (const s of sessions) {
    for (const r of s.ratings || []) {
      const m = s.rated[r.n - 1];
      lines.push([...[s.id, s.participant, r.n, m.kind, m.run, m.owner, m.built, ...RATING_ITEMS.map((i) => r.values[i.key]), r.ms, r.at].map(csvCell), ...m.genes].join(","));
    }
  }
  return lines.join("\n");
}
