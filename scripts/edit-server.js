import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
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
const expected = digest(EDIT_PASSWORD);
const secret = randomBytes(32);
const sign = (expiry) => createHmac("sha256", secret).update(expiry).digest("hex");
const index = await readFile(join(dist, "index.html"), "utf8");
const stylesheet = index.match(/<link rel="stylesheet"[^>]*href="(\/assets\/[\w.-]+\.css)"[^>]*>/)?.[1];
const login = (res, status = 200, message = "") => res.writeHead(status, {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Frame-Options": "DENY",
}).end(`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>登录 · 知序</title>
${stylesheet ? `<link rel="stylesheet" href="${stylesheet}">` : ""}
<style>
body{min-height:100dvh;display:grid;place-items:center;padding:16px}
.login{width:min(100%,380px);min-height:0;padding:clamp(20px,6vw,32px);border:1px solid var(--line);border-radius:var(--radius);background:var(--surface)}
.login h1{margin:0 0 24px;font:700 36px var(--serif)}
.login label,.login input,.login button{display:block;width:100%}
.login input{margin:8px 0 16px;padding:10px 12px;border:1px solid var(--line);border-radius:var(--radius);background:var(--surface);color:var(--ink);font:inherit}
.login .mode-button{padding:10px;background:var(--accent);color:white}
</style>
<main class="login"><h1>知序</h1><form action="/__login" method="post">
<label for="password">访问密码</label><input id="password" name="password" type="password" autocomplete="current-password" required>
${message ? `<p role="alert">${message}</p>` : ""}<button class="mode-button" type="submit">登录</button>
</form></main></html>`);
const edit = questionEditorMiddleware(root, console, false);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".json": "application/json" };

createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  try {
    const url = new URL(req.url, "http://localhost");
    const sameOrigin = req.headers.origin === `http://${req.headers.host}`;
    if (url.pathname === "/__login" && req.method === "POST") {
      if (!sameOrigin) return res.writeHead(403).end();
      let body = "";
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        body += chunk;
        if (body.length > 4096) return res.writeHead(413).end();
      }
      const password = new URLSearchParams(body).get("password") || "";
      if (!timingSafeEqual(digest(password), expected)) return login(res, 401, "密码不正确，请重试。");
      const expiry = String(Date.now() + 86400000);
      return res.writeHead(303, { Location: "/", "Cache-Control": "no-store",
        "Set-Cookie": `zhixu_session=${expiry}.${sign(expiry)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400`,
      }).end();
    }
    const session = req.headers.cookie?.match(/(?:^|;\s*)zhixu_session=(\d+)\.([a-f0-9]{64})(?:;|$)/);
    const authorized = session && Number(session[1]) > Date.now() &&
      timingSafeEqual(Buffer.from(session[2], "hex"), Buffer.from(sign(session[1]), "hex"));
    if (!authorized && url.pathname !== stylesheet) {
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) return login(res);
      return res.writeHead(401, { "Cache-Control": "no-store" }).end();
    }
    if (url.pathname === "/__question-editor") {
      if (!sameOrigin) {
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
