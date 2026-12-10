// Makes public/og.jpg, the picture shown when the site's link is shared.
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
  // The site's first screen, cropped to the shape link previews use.
  const server = serve(path.resolve("public"), 8791);
  const site = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  await site.goto("http://127.0.0.1:8791/"); await site.waitForTimeout(1500);
  await site.screenshot({ path: "/tmp/og.png", clip: { x: 0, y: 71, width: 1440, height: 756 } });
  await b.close(); server.close();
  execFileSync("python3", ["-c", `
from PIL import Image
Image.open('/tmp/og.png').convert('RGB').resize((1200,630), Image.LANCZOS).save('public/og.jpg','JPEG',quality=86,optimize=True)
`]);
  console.log("public/og.jpg written");
})();
