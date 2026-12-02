import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

test("远程编辑需要认证，保存后更新内容并拒绝过期修改", async () => {
  const root = await mkdtemp(join(tmpdir(), "zhixu-edit-test-"));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const password = "test-password-123456";
  let server;
  try {
    await mkdir(join(root, "dist"));
    await mkdir(join(root, "content/question"), { recursive: true });
    await writeFile(join(root, "dist/index.html"), "hello");
    const file = join(root, "content/question/test.md");
    await writeFile(file, '{"id":"test","type":"question","title":"原题"}\n\n## 参考回答\n\n原回答\n');
    server = spawn(process.execPath, [resolve("scripts/edit-server.js")], { cwd: root, stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, EDIT_PASSWORD: password, EDIT_PORT: String(port) } });
    await new Promise((ok, fail) => {
      server.stdout.once("data", ok);
      server.once("exit", (code) => fail(new Error(`服务提前退出: ${code}`)));
      server.once("error", fail);
    });
    let cookie;
    const call = (path, data, authenticated = true, origin = `http://127.0.0.1:${port}`) => new Promise((ok, fail) => {
      const req = request({ hostname: "127.0.0.1", port, path, method: data ? "POST" : "GET", headers: {
        ...(authenticated && cookie ? { Cookie: cookie } : {}),
        ...(data ? { "Content-Type": typeof data === "string" ? "application/x-www-form-urlencoded" : "application/json", Origin: origin } : {}),
      } }, (res) => { let body = ""; res.on("data", (chunk) => body += chunk); res.on("end", () => ok({ status: res.statusCode, body, headers: res.headers })); });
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
    const read = { id: "test", action: "read" };
    assert.equal((await call("/__question-editor", read, true, "https://example.com")).status, 403);
    const current = JSON.parse((await call("/__question-editor", read)).body);
    const save = { id: "test", action: "save", title: "新题", answer: "新回答", revision: current.revision };
    assert.equal((await call("/__question-editor", save)).status, 200);
    assert.equal((await call("/__question-editor", save)).status, 409);
    assert.match((await call("/__question-documents")).body, /新回答/);
    assert.match(await readFile(file, "utf8"), /新题/);
  } finally {
    if (server) server.kill();
    await rm(root, { recursive: true, force: true });
  }
});
