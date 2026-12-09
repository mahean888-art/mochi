// Builds the game as one self-contained file, with the engine inlined.
// The engine stays a normal ES module (web/engine.js) for the simulation and the tests.
//   node scripts/build.mjs            web/index.html   the study build (needs the study database)
//   node scripts/build.mjs --public   public/index.html  a public demo for an ordinary web host
import fs from "node:fs";

const isPublic = process.argv.includes("--public");
const engine = fs.readFileSync("web/engine.js", "utf8").replace(/^export /gm, "");
const src = fs.readFileSync("web/index.src.html", "utf8");
if (!src.includes("/*__ENGINE__*/")) throw new Error("Engine placeholder missing from web/index.src.html");
let out = src.replace("/*__ENGINE__*/", () => `// ---- engine.js v${/ENGINE_VERSION = "([^"]+)"/.exec(engine)[1]} (inlined by scripts/build.mjs)\n${engine}`);
if (isPublic) {
  if (out.split("const PUBLIC_DEMO = false;").length !== 2) throw new Error("PUBLIC_DEMO flag not found exactly once");
  out = out.replace("const PUBLIC_DEMO = false;", "const PUBLIC_DEMO = true;");
  fs.mkdirSync("public", { recursive: true });
}
const file = isPublic ? "public/index.html" : "web/index.html";
fs.writeFileSync(file, out);
console.log(`${file} written (${(out.length / 1024).toFixed(1)} KB)`);
