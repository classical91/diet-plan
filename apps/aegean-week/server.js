import { createReadStream, existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const port = Number(process.env.PORT) || 30005;

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8"
};

// Only the planner's own page, styles and modules; not this server, its package file or tests.
function isPublic(relativePath) {
  const parts = relativePath.split("/");
  if (parts.some((part) => !part || part.startsWith(".") || part === "test" || part === "node_modules")) return false;
  if (["server.js", "package.json", "package-lock.json"].includes(parts[parts.length - 1])) return false;
  return Object.hasOwn(mimeTypes, path.extname(relativePath));
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", `http://${request.headers.host}`);
    const requestedPath = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
    const filePath = path.join(__dirname, requestedPath);

    if (!isPublic(requestedPath) || !filePath.startsWith(__dirname + path.sep) || !existsSync(filePath)) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }

    const fileStats = await stat(filePath);
    if (!fileStats.isFile()) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }

    const ext = path.extname(filePath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    createReadStream(filePath).on("error", () => response.destroy()).pipe(response);
  } catch (error) {
    console.error(error);
    if (response.headersSent) return response.destroy();
    response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Server error");
  }
});

server.listen(port, () => {
  console.log(`Aegean Week is running at http://localhost:${port}`);
});
