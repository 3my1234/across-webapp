const http = require("http");
const fs = require("fs");
const path = require("path");
const { handleShare } = require("./advert-share");

const root = __dirname;
const port = Number(process.env.PORT || 5173);
// Coolify starts this with `npm start` (package.json), which uses port 3000.

const privateFiles = new Set(["server.js", "advert-share.js", "advert-share.test.js"]);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
};

http
  .createServer((req, res) => {
    const urlPath = req.url.split("?")[0];
    if (urlPath === "/health") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ ok: true, service: "across-webapp", status: "healthy" }));
      return;
    }
    // Shared advert links (/a/p/<id>, /a/s/<id>) and the Android app-link file.
    if (urlPath.startsWith("/a/") || urlPath === "/.well-known/assetlinks.json") {
      handleShare(urlPath, res).then(done => { if (!done) { res.writeHead(404); res.end("Not found"); } }).catch(() => { if (!res.headersSent) res.writeHead(500); res.end("Please try again"); });
      return;
    }
    const normalizedPath = urlPath === "/" ? "/index.html" : urlPath;
    const filePath = path.resolve(root, "." + normalizedPath);
    const relative = path.relative(root, filePath);
    if (relative.startsWith("..") || path.isAbsolute(relative) || relative.split(path.sep).some(part => part.startsWith("."))) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }

    // Only website files are served; the server's own code and notes are not.
    const type = types[path.extname(filePath)];
    if (!type || privateFiles.has(relative.split(path.sep).join("/"))) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "Content-Type": type, "Cache-Control": type.startsWith("text/html") ? "no-cache" : "public, max-age=3600" });
      res.end(req.method === "HEAD" ? undefined : data);
    });
  })
  .listen(port, () => {
    console.log(`Across preview running at http://localhost:${port}`);
  });
