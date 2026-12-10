// Builds the project website: public/index.html with the engine inlined, and public/favicon.svg.
// public/ is served as it is (Vercel, Root Directory "public"). The game is public/play/index.html.
//   node scripts/build-site.mjs           write the files
//   node scripts/build-site.mjs --check   compare with the committed files instead
// The pictures in public/img and public/og.jpg come from scripts/site-images.cjs.
import fs from "node:fs";
import { renderSVG } from "../web/engine.js";

// The machine in the site's tab and header.
export const MARK = [0.55, 0.62, 0.92, 0.9, 0.55, 0.3, 0.78, 0.45, 0.6, 0.85, 0.7, 0.35, 0.8, 0.4, 0.3, 0.85, 0.75, 0.97, 0.55, 0.85, 0.25, 0, 0.6, 0.6, 0, 0.7, 0.1, 0];

const engine = fs.readFileSync("web/engine.js", "utf8").replace(/^export /gm, "");
const src = fs.readFileSync("web/site.src.html", "utf8");
if (!src.includes("/*__ENGINE__*/")) throw new Error("Engine placeholder missing from web/site.src.html");
const files = {
  "public/index.html": src.replace("/*__ENGINE__*/", () => `// ---- engine.js v${/ENGINE_VERSION = "([^"]+)"/.exec(engine)[1]} (inlined by scripts/build-site.mjs)\n${engine}`),
  "public/favicon.svg": renderSVG(MARK, { size: 64 }) + "\n",
};
if (/[–—]/.test(files["public/index.html"].replace(engine, ""))) throw new Error("A dash slipped into the site's text");

if (process.argv.includes("--check")) {
  for (const [file, out] of Object.entries(files)) {
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== out) {
      console.error(`${file} is out of date. Run npm run build:site.`);
      process.exit(1);
    }
  }
  console.log("site is up to date");
} else {
  for (const [file, out] of Object.entries(files)) {
    fs.writeFileSync(file, out);
    console.log(`${file} written (${(out.length / 1024).toFixed(1)} KB)`);
  }
}
