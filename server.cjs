const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = path.join(__dirname, "dist", "client");
const host = "127.0.0.1";
const port = Number(process.env.WORDBOOK_PORT || 4173);
const origin = `http://${host}:${port}`;
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".gz": "application/gzip",
};

const server = http.createServer(async (request, response) => {
  if (!["GET", "HEAD"].includes(request.method)) {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  let file;
  try {
    const pathname = decodeURIComponent(new URL(request.url, origin).pathname);
    file = path.resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
    if (!file.startsWith(root + path.sep) || !contentTypes[path.extname(file)]) throw new Error();
    const stats = await fs.promises.stat(file);
    if (!stats.isFile()) throw new Error();
    response.writeHead(200, {
      "Content-Type": contentTypes[path.extname(file)],
      "Content-Length": stats.size,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
    });
    if (request.method === "HEAD") response.end();
    else fs.createReadStream(file).on("error", () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404).end("Not found");
  }
});
server.on("error", error => {
  console.error(error.code === "EADDRINUSE" ? `Port ${port} is already in use. Stop the other server or set WORDBOOK_PORT.` : error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(`Wordbook is running at ${origin}`);
  if (process.platform === "win32" && process.argv.includes("--open")) {
    const browser = spawn("explorer.exe", [origin], { detached: true, stdio: "ignore", windowsHide: true });
    browser.on("error", () => console.log(`Open ${origin} in your browser.`));
    browser.unref();
  }
});
