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
    await mkdir(join(root, "dist/media"));
    await mkdir(join(root, "content/question"), { recursive: true });
    await mkdir(join(root, "content/knowledge"));
    await writeFile(join(root, "dist/index.html"), "hello");
    await writeFile(join(root, "dist/app.js"), "console.log(123);");
    await writeFile(join(root, "dist/media/diagram.svg"), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    await writeFile(join(root, "tracks.json"), JSON.stringify({
      legacy: { title: "旧专题", questions: ["test"], mergedInto: "tools" },
      tools: { title: "工具", questions: ["test"] },
      other: { title: "其他技术问题", questions: [] },
    }));
    await writeFile(join(root, "projects.json"), JSON.stringify({
      first: { title: "项目一", questions: ["test"] },
      second: { title: "项目二", questions: [] },
    }));
    const file = join(root, "content/question/test.md");
    await writeFile(file, '{"id":"test","type":"question","title":"原题"}\n\n## 参考回答\n\n原回答\n');
    await writeFile(join(root, "content/knowledge/article.md"), '{"id":"article","type":"knowledge"}\n\n## 原理\n');
    const start = () => {
      server = spawn(process.execPath, [resolve("scripts/edit-server.js")], { cwd: root, stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, EDIT_PASSWORD: password, EDIT_PORT: String(port), EDIT_ORIGIN: "", RATINGS_FILE: "" } });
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
    const svg = await call("/media/diagram.svg");
    assert.equal(svg.status, 200);
    assert.equal(svg.headers["content-type"], "image/svg+xml");
    assert.match(svg.body, /^<svg/);
    assert.equal((await call("/media/diagram.svg", undefined, false)).status, 401);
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
    const indexPath = "/__question-documents?format=index&include=groups";
    assert.equal((await call(indexPath, undefined, false)).status, 401);
    const index = JSON.parse((await call(indexPath)).body);
    assert.equal(index.questions[0].title, "新题");
    assert.equal(index.questions[0].body, undefined);
    const bodies = JSON.parse((await call("/__question-documents?format=bodies&ids=test,missing")).body);
    assert.deepEqual(bodies.map(({ id }) => id), ["test"]);
    assert.match(bodies[0].body, /新回答/);
    assert.equal(bodies[0].bodyRevision, index.questions[0].bodyRevision);
    assert.match(await readFile(file, "utf8"), /新题/);
    assert.match(JSON.parse((await readFile(file, "utf8")).split("\n")[0]).updatedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);

    const libraryPath = "/__question-documents?include=groups";
    const library = async () => JSON.parse((await call(libraryPath)).body);
    const organize = (data, revision, authenticated = true, origin) =>
      call("/__question-editor", { ...data, revision }, authenticated, origin);
    let view = await library();
    assert.deepEqual(view.tracks.tools.questions, ["test"]);
    assert.equal((await call(libraryPath, undefined, false)).status, 401);
    const create = { action: "track-create", title: "新专题" };
    assert.equal((await organize(create, view.revision, false)).status, 401);
    assert.equal((await organize(create, view.revision, true, "https://example.com")).status, 403);
    const added = await organize(create, view.revision);
    assert.equal(added.status, 200);
    const { id: topic } = JSON.parse(added.body);
    assert.equal((await organize(create, view.revision)).status, 409);
    view = await library();
    assert.deepEqual(view.tracks[topic], { title: "新专题", questions: [] });
    assert.equal((await organize(create, view.revision)).status, 409);
    assert.equal((await organize({ action: "track-rename", id: topic, title: "新名称" }, view.revision)).status, 200);
    view = await library();
    assert.equal(view.tracks[topic].title, "新名称");
    const membership = { action: "question-groups", id: "test", tracks: [topic, "tools", "other"], projects: ["first", "second"] };
    assert.equal((await organize({ ...membership, tracks: ["legacy"] }, view.revision)).status, 400);
    assert.equal((await organize({ ...membership, id: "article" }, view.revision)).status, 404);
    assert.equal((await organize(membership, view.revision)).status, 200);
    view = await library();
    for (const id of [topic, "tools", "other"]) assert.deepEqual(view.tracks[id].questions, ["test"]);
    for (const id of ["first", "second"]) assert.deepEqual(view.projects[id].questions, ["test"]);
    assert.equal((await organize({ ...membership, tracks: [topic], projects: ["second"] }, view.revision)).status, 200);
    view = await library();
    assert.deepEqual(view.tracks.tools.questions, []);
    assert.deepEqual(view.tracks.legacy.questions, []);
    assert.deepEqual(view.tracks.other.questions, []);
    assert.deepEqual(view.projects.first.questions, []);
    assert.equal((await organize({ action: "track-delete", id: "other" }, view.revision)).status, 404);
    assert.equal((await organize({ action: "track-delete", id: "tools" }, view.revision)).status, 200);
    view = await library();
    assert.equal(view.tracks.tools, undefined);
    assert.equal(view.tracks.legacy, undefined);
    assert.deepEqual(view.tracks[topic].questions, ["test"]);
    assert.match(await readFile(file, "utf8"), /新回答/);

    const endpoint = "/__ratings";
    assert.equal((await call(endpoint, undefined, false)).status, 401);
    assert.equal((await call(endpoint, { id: "test", score: 5 }, false)).status, 401);
    assert.equal((await call(endpoint, { id: "test", score: 5 }, true, "https://example.com")).status, 403);
    assert.deepEqual(JSON.parse((await call(endpoint)).body), {});
    assert.equal((await call(endpoint, { id: "test", score: 7 })).status, 400);
    assert.equal((await call(endpoint, { id: "missing", score: 3 })).status, 400);
    const writes = await Promise.all([call(endpoint, { id: "test", score: 5 }), call(endpoint, { id: "article", score: 3 })]);
    assert.deepEqual(writes.map(({ status }) => status), [200, 200]);
    const ratingsFile = join(root, "private/shared-ratings.json");
    assert.equal(await readFile(ratingsFile, "utf8"), '{\n  "article": 3,\n  "test": 5\n}\n');
    assert.equal((await call("/private/shared-ratings.json")).status, 404);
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
    await writeFile(ratingsFile, '{\n  "test": 2\n}\n');
    assert.deepEqual(JSON.parse((await call(endpoint)).body), { test: 2 });
  } finally {
    if (server) server.kill();
    await rm(root, { recursive: true, force: true });
  }
});
