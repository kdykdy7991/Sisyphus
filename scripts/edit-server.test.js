import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";

test("远程编辑需要认证，保存后更新内容并拒绝过期修改", async () => {
  const root = await mkdtemp(join(tmpdir(), "zhixu-edit-test-"));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const password = "test-password";
  let server;
  try {
    await mkdir(join(root, "dist"));
    await mkdir(join(root, "content/question"), { recursive: true });
    await mkdir(join(root, "content/knowledge"));
    await writeFile(join(root, "dist/index.html"), "hello");
    await writeFile(join(root, "dist/app.js"), "console.log(123);");
    const file = join(root, "content/question/test.md");
    await writeFile(file, '{"id":"test","type":"question","title":"原题"}\n\n## 参考回答\n\n原回答\n');
    await writeFile(join(root, "content/knowledge/article.md"), '{"id":"article","type":"knowledge"}\n\n## 原理\n');
    const start = () => {
      server = spawn(process.execPath, [resolve("scripts/edit-server.js")], { cwd: root, stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, EDIT_PASSWORD: password, EDIT_PORT: String(port), EDIT_ORIGIN: "", RATINGS_FILE: "private/ratings.json" } });
      return new Promise((ok, fail) => {
        server.stdout.once("data", ok);
        server.once("exit", (code) => fail(new Error(`服务提前退出: ${code}`)));
        server.once("error", fail);
      });
    };
    await start();
    let cookie;
    const call = (path, data, authenticated = true, origin = `http://127.0.0.1:${port}`, encoding) => new Promise((ok, fail) => {
      const req = request({ hostname: "127.0.0.1", port, path, method: data ? "POST" : "GET", headers: {
        ...(encoding ? { "Accept-Encoding": encoding } : {}),
        ...(authenticated && cookie ? { Cookie: cookie } : {}),
        ...(data ? { "Content-Type": typeof data === "string" ? "application/x-www-form-urlencoded" : "application/json", Origin: origin } : {}),
      } }, (res) => { const chunks = []; res.on("data", (chunk) => chunks.push(chunk)); res.on("end", () => {
        const bytes = Buffer.concat(chunks);
        const body = (res.headers["content-encoding"] === "gzip" ? gunzipSync(bytes) : bytes).toString();
        ok({ status: res.statusCode, body, headers: res.headers });
      }); });
      req.on("error", fail);
      req.end(typeof data === "string" ? data : data && JSON.stringify(data));
    });
    const page = await call("/");
    assert.match(page.body, /type="password"/);
    assert.equal(page.headers["www-authenticate"], undefined);
    assert.equal((await call("/__question-documents")).status, 401);
    assert.equal((await call("/__login", "password=wrong")).status, 401);
    const loggedIn = await call("/__login", new URLSearchParams({ password }).toString());
    assert.equal(loggedIn.status, 303);
    cookie = loggedIn.headers["set-cookie"][0].split(";")[0];
    assert.equal((await call("/")).body, "hello");
    for (const path of ["/app.js", "/__question-documents"]) {
      const plain = await call(path);
      const compressed = await call(path, undefined, true, undefined, "br, gzip");
      const optedOut = await call(path, undefined, true, undefined, "*;q=0.5, gzip;q=0");
      const denied = await call(path, undefined, false, undefined, "gzip");
      assert.equal(compressed.headers["content-encoding"], "gzip");
      assert.equal(compressed.headers.vary, "Accept-Encoding");
      assert.equal(compressed.body, plain.body);
      assert.equal(optedOut.headers["content-encoding"], undefined);
      assert.equal(optedOut.body, plain.body);
      assert.equal(denied.status, 401);
    }
    const read = { id: "test", action: "read" };
    assert.equal((await call("/__question-editor", read, true, "https://example.com")).status, 403);
    const current = JSON.parse((await call("/__question-editor", read)).body);
    const save = { id: "test", action: "save", title: "新题", answer: "新回答", revision: current.revision };
    assert.equal((await call("/__question-editor", save)).status, 200);
    assert.equal((await call("/__question-editor", save)).status, 409);
    assert.match((await call("/__question-documents")).body, /新回答/);
    assert.match(await readFile(file, "utf8"), /新题/);
    assert.match(JSON.parse((await readFile(file, "utf8")).split("\n")[0]).updatedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

    const endpoint = "/__ratings";
    assert.equal((await call(endpoint, undefined, false)).status, 401);
    assert.equal((await call(endpoint, { id: "test", score: 5 }, false)).status, 401);
    assert.equal((await call(endpoint, { id: "test", score: 5 }, true, "https://example.com")).status, 403);
    assert.deepEqual(JSON.parse((await call(endpoint)).body), {});
    assert.equal((await call(endpoint, { id: "test", score: 7 })).status, 400);
    assert.equal((await call(endpoint, { id: "missing", score: 3 })).status, 400);
    const writes = await Promise.all([call(endpoint, { id: "test", score: 5 }), call(endpoint, { id: "article", score: 3 })]);
    assert.deepEqual(writes.map(({ status }) => status), [200, 200]);
    const ratingsFile = join(root, "private/ratings.json");
    assert.deepEqual(JSON.parse(await readFile(ratingsFile, "utf8")), { test: 5, article: 3 });
    assert.equal((await call("/private/ratings.json")).status, 404);
    const secondLogin = await call("/__login", new URLSearchParams({ password }).toString(), false);
    cookie = secondLogin.headers["set-cookie"][0].split(";")[0];
    assert.deepEqual(JSON.parse((await call(endpoint)).body), { test: 5, article: 3 });
    assert.deepEqual(JSON.parse((await call(endpoint, { id: "article", score: 0 })).body), { test: 5 });
    assert.deepEqual(JSON.parse((await call(endpoint, { import: { test: 1, article: 4, missing: 3 } })).body), { test: 5, article: 4 });
    await new Promise((ok) => { server.once("exit", ok); server.kill(); });
    await start();
    const restartedLogin = await call("/__login", new URLSearchParams({ password }).toString(), false);
    cookie = restartedLogin.headers["set-cookie"][0].split(";")[0];
    assert.deepEqual(JSON.parse((await call(endpoint)).body), { test: 5, article: 4 });
  } finally {
    if (server) server.kill();
    await rm(root, { recursive: true, force: true });
  }
});
