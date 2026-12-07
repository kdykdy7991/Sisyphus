import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { extname, join, resolve, sep } from "node:path";
import { questionDocuments, questionEditorMiddleware, ratingDocumentIds } from "./question-editor.js";
import { defaultRatingsFile, ratingsMiddleware } from "./server-ratings.js";

const root = await realpath(process.cwd());
const dist = await realpath(join(root, "dist"));
const { EDIT_PASSWORD } = process.env;
if (!EDIT_PASSWORD)
  throw new Error("设置 EDIT_PASSWORD。");
const digest = (value) => createHash("sha256").update(value).digest();
const expected = digest(EDIT_PASSWORD);
const secret = randomBytes(32);
const sign = (expiry) => createHmac("sha256", secret).update(expiry).digest("hex");
const index = await readFile(join(dist, "index.html"), "utf8");
const stylesheet = index.match(/<link rel="stylesheet"[^>]*href="(\/assets\/[\w.-]+\.css)"[^>]*>/)?.[1];
const wordmark = "/home-wordmark.png";
const login = (res, status = 200, message = "") => res.writeHead(status, {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Frame-Options": "DENY",
}).end(`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>登录 · 知序</title>
${stylesheet ? `<link rel="stylesheet" href="${stylesheet}">` : ""}
<body class="login-page"><main class="login"><header class="login-brand"><h1 lang="en"><img src="${wordmark}" alt="You Know Nothing." width="2172" height="724"></h1><p>知识库与面试练习</p>
</header><form action="/__login" method="post"><h2>登录</h2>
<label for="password">访问密码</label><input id="password" name="password" type="password" autocomplete="current-password" required>
${message ? `<p role="alert">${message}</p>` : ""}<button class="mode-button button-primary" type="submit">登录</button>
</form></main></body></html>`);
const rateableIds = await ratingDocumentIds(root);
const edit = questionEditorMiddleware(root, console, false, rateableIds);
const ratingsFile = resolve(root, process.env.RATINGS_FILE || defaultRatingsFile);
if (ratingsFile === dist || ratingsFile.startsWith(dist + sep)) throw new Error("RATINGS_FILE 必须位于 dist 之外。");
const ratings = ratingsMiddleware(ratingsFile, () => rateableIds);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".json": "application/json" };

const compress = promisify(gzip);
function acceptsGzip(header = "") {
  const encodings = new Map(header.toLowerCase().split(",").map((entry) => {
    const [coding, ...params] = entry.trim().split(";");
    const quality = params.map((param) => param.trim()).find((param) => param.startsWith("q="));
    return [coding.trim(), quality === undefined ? 1 : Number(quality.slice(2))];
  }));
  const quality = encodings.get("gzip") ?? encodings.get("*") ?? 0;
  return quality > 0 && quality <= 1;
}
async function sendCompressible(req, res, headers, body) {
  headers.Vary = "Accept-Encoding";
  if (acceptsGzip(req.headers["accept-encoding"])) {
    headers["Content-Encoding"] = "gzip";
    if (body !== undefined) body = await compress(body);
  }
  res.writeHead(200, headers).end(body);
}

createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  try {
    const url = new URL(req.url, "http://localhost");
    const sameOrigin = req.headers.origin === (process.env.EDIT_ORIGIN || `http://${req.headers.host}`);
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
    if (!authorized && url.pathname !== stylesheet && url.pathname !== wordmark) {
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
    if (url.pathname === "/__ratings") {
      if (req.method === "POST" && !sameOrigin) return res.writeHead(403).end();
      await ratings(req, res);
      return;
    }
    if (url.pathname === "/__question-documents" && req.method === "GET") {
      const params = url.searchParams;
      await sendCompressible(req, res, {
        "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
      }, JSON.stringify(await questionDocuments(root, params.get("include") === "groups", params)));
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405).end();
      return;
    }
    const staticRoot = /^\/media\/q-import-[a-f0-9]{24}\.(?:svg|png|jpe?g|gif|webp|avif)$/.test(url.pathname) ? join(root, "public") : dist;
    const path = resolve(staticRoot, "." + decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname));
    if (!path.startsWith(staticRoot + sep) || await realpath(path) !== path || !(await stat(path)).isFile()) {
      res.writeHead(404).end();
      return;
    }
    const extension = extname(path);
    const headers = { "Content-Type": types[extension] || "application/octet-stream", "Cache-Control": "no-cache" };
    const body = req.method === "HEAD" ? undefined : await readFile(path);
    if (extension === ".js") await sendCompressible(req, res, headers, body);
    else res.writeHead(200, headers).end(body);
  } catch (error) {
    if (error.code !== "ENOENT") console.error(error);
    if (!res.headersSent) res.writeHead(error.code === "ENOENT" ? 404 : 500);
    res.end();
  }
}).listen(Number(process.env.EDIT_PORT || 8080), process.env.EDIT_HOST || "127.0.0.1", () => console.log("编辑站点已启动"));
