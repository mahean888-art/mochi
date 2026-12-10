// Builds the project website: public/index.html with the engine inlined, and public/favicon.svg from web/mark.svg.
// public/ is served as it is (Vercel, Root Directory "public"). The game is public/play/index.html.
//   node scripts/build-site.mjs           write the files
//   node scripts/build-site.mjs --check   compare with the committed files instead
// The pictures in public/img and public/og.jpg come from scripts/site-images.cjs.
import fs from "node:fs";

const engine = fs.readFileSync("web/engine.js", "utf8").replace(/^export /gm, "");
const src = fs.readFileSync("web/site.src.html", "utf8");
if (!src.includes("/*__ENGINE__*/")) throw new Error("Engine placeholder missing from web/site.src.html");
const files = {
  "public/index.html": src.replace("/*__ENGINE__*/", () => `// ---- engine.js v${/ENGINE_VERSION = "([^"]+)"/.exec(engine)[1]} (inlined by scripts/build-site.mjs)\n${engine}`),
  "public/favicon.svg": fs.readFileSync("web/mark.svg", "utf8"), // the hand-drawn mark in the header and the tab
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
