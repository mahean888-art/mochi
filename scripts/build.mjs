// Builds the game as one self-contained file, with the engine inlined.
// The engine stays a normal ES module (web/engine.js) for the simulation and the tests.
//   node scripts/build.mjs            web/index.html   the study build (needs the study database)
//   node scripts/build.mjs --public   public/play/index.html  the web build (hosted database when web/remote.json exists)
// Both files are committed, so a web host can serve public/ with no build step.
// public/index.html is the project website (scripts/build-site.mjs); the game lives at /play/.
// Add --check to compare with the committed file instead of writing it.
import fs from "node:fs";

const isPublic = process.argv.includes("--public");
const engine = fs.readFileSync("web/engine.js", "utf8").replace(/^export /gm, "");
const src = fs.readFileSync("web/index.src.html", "utf8");
if (!src.includes("/*__ENGINE__*/")) throw new Error("Engine placeholder missing from web/index.src.html");
let out = src.replace("/*__ENGINE__*/", () => `// ---- engine.js v${/ENGINE_VERSION = "([^"]+)"/.exec(engine)[1]} (inlined by scripts/build.mjs)\n${engine}`);
if (isPublic) {
  // With web/remote.json the public page saves to the hosted database (docs/remote.md).
  // Without it the page is a demo that keeps everything in the visitor's browser.
  const flag = fs.existsSync("web/remote.json") ? "const REMOTE = null;" : "const PUBLIC_DEMO = false;";
  if (out.split(flag).length !== 2) throw new Error(`${flag} not found exactly once`);
  if (flag.startsWith("const REMOTE")) {
    const cfg = JSON.parse(fs.readFileSync("web/remote.json", "utf8"));
    if (!/^https?:\/\//.test(cfg.url) || typeof cfg.key !== "string" || cfg.key.length < 20) throw new Error("web/remote.json needs url and key");
    out = out.replace(flag, () => `const REMOTE = ${JSON.stringify({ url: cfg.url, key: cfg.key, studyOpen: cfg.studyOpen === true })};`);
  } else out = out.replace(flag, "const PUBLIC_DEMO = true;");
}
const file = isPublic ? "public/play/index.html" : "web/index.html";
if (process.argv.includes("--check")) {
  if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== out) {
    console.error(`${file} is out of date. Run npm run build and npm run build:public.`);
    process.exit(1);
  }
  console.log(`${file} is up to date`);
} else {
  if (isPublic) fs.mkdirSync("public/play", { recursive: true });
  fs.writeFileSync(file, out);
  console.log(`${file} written (${(out.length / 1024).toFixed(1)} KB)`);
}
