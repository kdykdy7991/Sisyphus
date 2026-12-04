import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { createServer } from "vite";
import { prepareQuestionImport } from "./question-import.js";
import { questionEditor } from "./question-editor.js";

function zip(entries) {
  const run = spawnSync("python3", ["-c", `
import io, json, sys, zipfile
stream = io.BytesIO()
with zipfile.ZipFile(stream, 'w', zipfile.ZIP_DEFLATED) as archive:
    for name, text in json.load(sys.stdin).items():
        archive.writestr(name, text)
sys.stdout.buffer.write(stream.getvalue())
`], { input: JSON.stringify(entries) });
  assert.equal(run.status, 0, run.stderr.toString());
  return run.stdout;
}

const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100"/></svg>';

test("rejects unsafe archive entries and SVG, and skips executable content", async () => {
  await assert.rejects(prepareQuestionImport("/tmp", zip({ "../bad.md": "dummy" }), []), /不安全/);
  await assert.rejects(prepareQuestionImport("/tmp", zip({ "image.svg": svg.replace("</svg>", "<script/></svg>") }), []), /静态/);
  await assert.rejects(prepareQuestionImport("/tmp", zip({ "script.py": "print(1)" }), []), /Markdown/);
});

test("a package without an ID updates the uniquely titled question", async () => {
  const previous = { path: "/tmp/q-old.md", raw: "old", meta: {
    id: "q-old", title: "同名题", type: "question", category: "Agent 工程", stage: "核心原理", related: [],
  } };
  const archive = zip({ "question.md": "# 同名题\n\n## 参考回答\n\n新的回答。" });
  const plan = await prepareQuestionImport("/tmp", archive, [previous]);
  assert.equal(plan.changes[0].previous, previous);
  await assert.rejects(prepareQuestionImport("/tmp", archive, [previous, { ...previous, meta: { ...previous.meta, id: "q-duplicate" } }]), /同名/);
});

test("the development site reads and rates imported questions with the Vite watcher disabled", async () => {
  const root = await mkdtemp(join(tmpdir(), "zhixu-dev-question-import-"));
  let vite;
  try {
    for (const type of ["knowledge", "question", "record", "reference"])
      await mkdir(join(root, "content", type), { recursive: true });
    await writeFile(join(root, "tracks.json"), "{}");
    await writeFile(join(root, "projects.json"), "{}");
    vite = await createServer({ root, configFile: false, plugins: [questionEditor()],
      server: { host: "127.0.0.1", port: 30000 + Math.floor(Math.random() * 10000), watch: null, hmr: false },
      optimizeDeps: { noDiscovery: true } });
    await vite.listen();
    const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
    const readQuestions = () => fetch(origin + "/__question-documents");
    assert.deepEqual(await (await readQuestions()).json(), []);

    const archive = zip({ "q-dev-import.md": "# 本地导入\n\n## 面试回答\n\n刚保存的参考回答。" });
    const send = (mode, revision) => fetch(origin + "/__question-editor?mode=" + mode, {
      method: "POST", body: archive,
      headers: { Origin: origin, "Content-Type": "application/zip", ...(revision ? { "If-Match": `"${revision}"` } : {}) },
    });
    const preview = await (await send("preview")).json();
    assert.equal((await send("save", preview.revision)).status, 200);
    const response = await readQuestions();
    assert.equal(response.headers.get("cache-control"), "no-store");
    const [question] = await response.json();
    assert.equal(JSON.parse(question.split("\n")[0]).id, "q-dev-import");
    assert.match(question, /刚保存的参考回答/);
    const library = async () => (await fetch(origin + "/__question-documents?include=groups")).json();
    const view = await library();
    assert.deepEqual(view.questions, [question]);
    assert.deepEqual(view.tracks, {});
    const newTrack = await fetch(origin + "/__question-editor", {
      method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "track-create", title: "本地专题", revision: view.revision }),
    });
    assert.equal(newTrack.status, 200);
    const { id } = await newTrack.json();
    assert.equal((await library()).tracks[id].title, "本地专题");

    const ratings = origin + "/__ratings";
    const rate = (id, score, requestOrigin = origin) => fetch(ratings, {
      method: "POST",
      headers: { Origin: requestOrigin, "Content-Type": "application/json" },
      body: JSON.stringify({ id, score }),
    });
    assert.deepEqual(await (await fetch(ratings)).json(), {});
    assert.equal((await rate("q-dev-import", 4, "https://example.com")).status, 403);
    assert.equal((await rate("q-missing", 4)).status, 400);
    assert.deepEqual(await (await rate("q-dev-import", 4)).json(), { "q-dev-import": 4 });
    assert.deepEqual(JSON.parse(await readFile(join(root, "private/shared-ratings.json"), "utf8")), { "q-dev-import": 4 });
    assert.deepEqual(await (await fetch(ratings)).json(), { "q-dev-import": 4 });
    assert.deepEqual(await (await rate("q-dev-import", 0)).json(), {});
  } finally {
    await vite?.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("previews and publishes ZIP questions through the authenticated production service", async () => {
  const root = await mkdtemp(join(tmpdir(), "zhixu-question-import-"));
  const port = 30000 + Math.floor(Math.random() * 10000);
  const url = `http://127.0.0.1:${port}`;
  let child;
  try {
    for (const dir of ["dist", "public/media", "content/knowledge", "content/question", "content/record", "content/reference"])
      await mkdir(join(root, dir), { recursive: true });
    await writeFile(join(root, "dist/index.html"), "Import test");
    const existing = join(root, "content/question/q-existing.md");
    const newFile = join(root, "content/question/q-fresh.md");
    const existingMeta = { id: "q-existing", type: "question", title: "旧题", category: "Agent 工程", stage: "核心原理", date: "2026-12-01", tags: [], related: [] };
    const old = JSON.stringify(existingMeta) + "\n\n## 参考回答\n\n旧正文。\n";
    await writeFile(existing, old);
    child = spawn(process.execPath, [resolve("scripts/edit-server.js")], { cwd: root, stdio: ["ignore", "pipe", "inherit"],
      env: { ...process.env, EDIT_HOST: "127.0.0.1", EDIT_PORT: String(port), EDIT_ORIGIN: "", EDIT_PASSWORD: "test-password", RATINGS_FILE: "private/ratings.json" } });
    await Promise.race([once(child.stdout, "data"), once(child, "exit").then(() => { throw new Error("Import test service exited."); })]);

    const archive = zip({
      "package/q-existing.md": "# 更新题目\r\n\r\n\x60q-existing\x60\r\n\r\n## 1. 面试回答\r\n\r\n新正文。\r\n\r\n![测试图](assets/diagram.svg)\r\n\r\n教学示例在 \x60examples/test.py\x60。\r\n",
      "package/assets/diagram.svg": svg,
      "package/examples/test.py": "raise RuntimeError('example code must not run during import')\n",
      "package/q-fresh.md": "# 新题\n\n## 参考回答\n\n新题答案详见[更新题目](#/doc/q-existing)。\n",
    });
    const endpoint = url + "/__question-editor";
    const headers = { Origin: url, "Content-Type": "application/zip" };
    assert.equal((await fetch(endpoint + "?mode=preview", { method: "POST", headers, body: archive })).status, 401);
    const login = await fetch(url + "/__login", { method: "POST", redirect: "manual", headers: { Origin: url }, body: new URLSearchParams({ password: "test-password" }) });
    assert.equal(login.status, 303);
    headers.Cookie = login.headers.get("set-cookie").split(";", 1)[0];
    const send = (mode, revision) => fetch(endpoint + "?mode=" + mode, { method: "POST", body: archive,
      headers: { ...headers, ...(revision ? { "If-Match": `"${revision}"` } : {}) } });
    const preview = await send("preview");
    assert.equal(preview.status, 200);
    const initial = await preview.json();
    assert.deepEqual(initial.questions.map((item) => [item.id, item.replacing]), [["q-existing", true], ["q-fresh", false]]);
    assert.equal(await readFile(existing, "utf8"), old);
    await assert.rejects(readFile(newFile), { code: "ENOENT" });

    await writeFile(existing, old.replace("旧正文", "线上修改"));
    assert.equal((await send("save", initial.revision)).status, 409);
    const fresh = await (await send("preview")).json();
    assert.equal((await send("save", fresh.revision)).status, 200);
    const raw = await readFile(existing, "utf8");
    assert.match(raw, /## 参考回答\n\n新正文/);
    assert.match(raw, /```python\nraise RuntimeError/);
    assert.equal(JSON.parse(raw.split("\n")[0]).stage, "核心原理");
    assert.match(await readFile(newFile, "utf8"), /## 参考回答\n\n新题答案/);
    const href = raw.match(/\]\((\/media\/q-import-[a-f0-9]+\.svg)\)/)[1];
    assert.equal(await (await fetch(url + href, { headers: { Cookie: headers.Cookie } })).text(), svg);
    const docs = await (await fetch(url + "/__question-documents", { headers: { Cookie: headers.Cookie } })).json();
    assert.ok(docs.some((doc) => doc.includes('"id":"q-fresh"')));
    const rating = await fetch(url + "/__ratings", { method: "POST", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ id: "q-fresh", score: 4 }) });
    assert.equal(rating.status, 200);
    assert.equal((await rating.json())["q-fresh"], 4);
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) {
      const stopped = once(child, "exit");
      child.kill();
      await stopped;
    }
    await rm(root, { recursive: true, force: true });
  }
});
