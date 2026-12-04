import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { questionDocuments, questionEditorMiddleware } from "./question-editor.js";

test("delete archives the original, preserves follow-ups and removes active references", async () => {
  const root = await mkdtemp(join(tmpdir(), "zhixu-question-delete-"));
  const target = "q-delete";
  const files = new Map();
  function document(type, id, body, meta = {}) {
    const header = { id, type, title: id, category: "Agent 工程", date: "2026-12-01", related: [], ...meta };
    files.set(`content/${type}/${id}.md`, JSON.stringify(header) + "\n\n" + body + "\n");
  }
  const question = (id, text, meta) => document("question", id, "## 参考回答\n\n" + text, { stage: "工程实践", ...meta });
  question(target, "待归档。", { parent: "q-parent", followups: ["q-child"] });
  question("q-parent", "父题保留。", { followups: [target] });
  question("q-child", "追问保留。", { parent: target });
  question("q-next", "下一题保留。", { related: [target, "q-child"] });
  document("knowledge", "guide", "## 关联\n\n[**题目**](#/doc/q-delete) 与 [保留](q-next.md)。\n\n```md\n[**题目**](#/doc/q-delete)\n```", { related: [target] });
  document("record", "record", "## 关联\n\n[旧问答][q]\n\n[q]: q-delete.md");
  for (const name of ["tracks.json", "projects.json"])
    files.set(name, JSON.stringify({ group: { title: "例", questions: [target, "q-next"], ...(name === "tracks.json" ? { related: [target] } : {}) } }, null, 2) + "\n");

  const rates = new Set([target, "q-next"]);
  const editor = questionEditorMiddleware(root, console, true, rates);
  const server = createServer(editor);
  try {
    for (const type of ["question", "knowledge", "record", "reference"]) await mkdir(join(root, "content", type), { recursive: true });
    for (const [path, raw] of files) await writeFile(join(root, path), raw);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = `http://127.0.0.1:${server.address().port}`;
    const request = (action, revision, id = target, requestOrigin = origin) => fetch(origin + "/__question-editor", {
      method: "POST", headers: { Origin: requestOrigin, "Content-Type": "application/json" }, body: JSON.stringify({ id, action, revision }),
    });
    const preview = await (await request("delete-info")).json();
    assert.equal(preview.title, target);
    assert.equal((await request("delete", preview.revision, target, "http://example.com")).status, 403);
    assert.equal((await request("delete", "stale")).status, 409);
    assert.equal((await request("delete", preview.revision, "guide")).status, 404);
    assert.equal((await request("delete", preview.revision)).status, 200);
    assert.equal((await request("delete", preview.revision)).status, 404);

    const load = (path) => readFile(join(root, path), "utf8");
    const metadata = async (path) => JSON.parse((await load(path)).split("\n")[0]);
    const targetPath = `content/question/${target}.md`;
    assert.equal(rates.has(target), false);
    await assert.rejects(load(targetPath), { code: "ENOENT" });
    assert.deepEqual((await metadata("content/question/q-parent.md")).followups, []);
    assert.equal((await metadata("content/question/q-child.md")).parent, undefined);
    assert.deepEqual((await metadata("content/question/q-next.md")).related, ["q-child"]);
    const guide = await load("content/knowledge/guide.md");
    assert.match(guide, /\*\*题目\*\* 与 \[保留\]\(q-next.md\)/);
    assert.match(guide, /```md\n\[\*\*题目\*\*\]\(#\/doc\/q-delete\)\n```/);
    assert.match(await load("content/record/record.md"), /## 关联\n\n旧问答/);
    assert.deepEqual(JSON.parse(await load("tracks.json")).group, { title: "例", questions: ["q-next"], related: [] });
    assert.deepEqual(JSON.parse(await load("projects.json")).group.questions, ["q-next"]);
    assert.ok((await questionDocuments(root)).every((doc) => JSON.parse(doc.split("\n")[0]).id !== target));
    const trash = join(root, "private/deleted-questions");
    const [backup] = await readdir(trash);
    assert.equal(await readFile(join(trash, backup, targetPath), "utf8"), files.get(targetPath));
    assert.equal(await readFile(join(trash, backup, "tracks.json"), "utf8"), files.get("tracks.json"));
  } finally {
    server.close();
    await rm(root, { recursive: true, force: true });
  }
});
