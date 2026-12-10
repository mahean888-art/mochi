// Makes the pictures the website uses: public/img/workshop.webp (a screen of the game) and
// public/og.jpg (the picture shown when the site's link is shared).
// Needs Playwright and Python with Pillow. Run from the repository root after building:
//   node scripts/build.mjs && node scripts/build-site.mjs && node scripts/site-images.cjs
const { chromium } = require("playwright");
const http = require("http");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const types = { ".html": "text/html", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp", ".jpg": "image/jpeg" };
const serve = (root, port) => http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(port, "127.0.0.1");

(async () => {
  const b = await chromium.launch();
  // 1. The workshop, early in a run under the home question (code DEMO2 starts with home).
  const game = await (await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, reducedMotion: "reduce" })).newPage();
  await game.goto("file://" + path.resolve("web/index.html"));
  await game.addStyleTag({ content: "#note{display:none!important}" });
  await game.fill("#pcode", "DEMO2"); await game.check("#agree"); await game.click("#start");
  await game.waitForSelector("#go"); await game.click("#go"); await game.waitForSelector(".stand");
  for (let i = 0; i < 4; i++) { const st = await game.$$(".stand:not([disabled])"); await st[i % 2].click(); await game.waitForTimeout(350); }
  await game.waitForTimeout(900);
  await game.screenshot({ path: "/tmp/workshop.png" });
  // 2. The site's first screen, cropped to the shape link previews use.
  const server = serve(path.resolve("public"), 8791);
  const site = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  await site.goto("http://127.0.0.1:8791/"); await site.waitForTimeout(1500);
  await site.screenshot({ path: "/tmp/og.png", clip: { x: 0, y: 71, width: 1440, height: 756 } });
  await b.close(); server.close();
  execFileSync("python3", ["-c", `
from PIL import Image
Image.open('/tmp/workshop.png').convert('RGB').resize((1600,1000), Image.LANCZOS).save('public/img/workshop.webp','WEBP',quality=80,method=6)
Image.open('/tmp/og.png').convert('RGB').resize((1200,630), Image.LANCZOS).save('public/og.jpg','JPEG',quality=86,optimize=True)
`]);
  console.log("public/img/workshop.webp and public/og.jpg written");
})();
