import { createHash, timingSafeEqual } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { questionDocuments, questionEditorMiddleware } from "./question-editor.js";

const root = await realpath(process.cwd());
const dist = await realpath(join(root, "dist"));
const { EDIT_PASSWORD } = process.env;
if (!EDIT_PASSWORD || EDIT_PASSWORD.length < 16)
  throw new Error("设置 EDIT_PASSWORD（至少 16 位）。");
const digest = (value) => createHash("sha256").update(value).digest();
const expected = digest(`editor:${EDIT_PASSWORD}`);
const edit = questionEditorMiddleware(root, console, false);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".json": "application/json" };

createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  const authorization = req.headers.authorization || "";
  const credentials = authorization.startsWith("Basic ") ? Buffer.from(authorization.slice(6), "base64").toString("utf8") : "";
  if (!timingSafeEqual(digest(credentials), expected)) {
    res.writeHead(401, { "WWW-Authenticate": 'Basic realm="Zhixu", charset="UTF-8"', "Cache-Control": "no-store" }).end();
    return;
  }
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/__question-editor") {
      if (req.headers.origin !== `http://${req.headers.host}`) {
        res.writeHead(403).end();
        return;
      }
      await edit(req, res);
      return;
    }
    if (url.pathname === "/__question-documents" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify(await questionDocuments(root)));
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405).end();
      return;
    }
    const path = resolve(dist, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    if (!path.startsWith(dist + sep) || await realpath(path) !== path || !(await stat(path)).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(req.method === "HEAD" ? undefined : await readFile(path));
  } catch (error) {
    if (error.code !== "ENOENT") console.error(error);
    if (!res.headersSent) res.writeHead(error.code === "ENOENT" ? 404 : 500);
    res.end();
  }
}).listen(Number(process.env.EDIT_PORT || 8080), process.env.EDIT_HOST || "127.0.0.1", () => console.log("编辑站点已启动"));
