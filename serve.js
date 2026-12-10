// 零依赖静态服务器：只用于本地预览，不要部署到公网。
// 用法：
//   node serve.js              -> 服务当前目录，端口 8391
//   node serve.js 8781 xp-2026 -> 服务 xp-2026 子目录，端口 8781
const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");

const port = Number(process.argv[2] || process.env.PORT || 8391);
const root = path.resolve(process.argv[3] || __dirname);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(url.parse(req.url).pathname || "/");
  } catch (e) {
    res.writeHead(400);
    res.end("Bad request");
    return;
  }
  if (pathname.endsWith("/")) pathname += "index.html";
  const file = path.resolve(root, "." + pathname);
  if (file !== root && !file.startsWith(root + path.sep)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not found: " + pathname);
      return;
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store"
    });
    res.end(data);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log("serving " + root);
  console.log("open http://127.0.0.1:" + port + "/index.html");
});
