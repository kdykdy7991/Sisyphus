import { docHref } from "./content-links.js";

export const importQuestionsControl = `<button class="mode-button" type="button" data-import-questions>导入问答</button>
  <dialog class="question-editor" aria-labelledby="question-import-title" data-question-import>
    <form>
      <h2 id="question-import-title">导入问答</h2>
      <label>题目压缩包<input type="file" name="archive" accept=".zip,application/zip"></label>
      <p>支持包含题目 Markdown 和配图的 ZIP，选中后先预览。</p>
      <p aria-live="polite" role="status"></p>
      <div data-import-preview hidden></div>
      <div class="question-editor-actions">
        <button type="button" class="mode-button" data-cancel>关闭</button>
        <button type="button" class="mode-button" data-retry-preview hidden>重新预览</button>
        <button type="submit" class="mode-button" disabled>确认导入</button>
      </div>
    </form>
  </dialog>`;

async function sendArchive(file, revision) {
  const headers = { "Content-Type": "application/zip" };
  if (revision) headers["If-Match"] = `"${revision}"`;
  const res = await fetch("/__question-editor?mode=" + (revision ? "save" : "preview"), { method: "POST", headers, body: file })
    .catch(() => { throw new Error("无法连接导入服务。"); });
  const result = await res.json().catch(() => null);
  if (res.status === 401) throw new Error("登录编辑站后再重新预览。");
  if (res.status === 403 && !result?.message) throw new Error("请从本机开发站或登录后的编辑站导入。");
  if (!res.ok || !result) throw new Error(result?.message || "无法连接导入服务。");
  return result;
}

export function mountQuestionImport(main) {
  const open = main.querySelector("[data-import-questions]");
  if (!open) return;
  const dialog = main.querySelector("[data-question-import]");
  const form = dialog.querySelector("form");
  const input = form.elements.archive;
  const status = form.querySelector('[role="status"]');
  const preview = form.querySelector("[data-import-preview]");
  const save = form.querySelector('[type="submit"]');
  const retry = form.querySelector("[data-retry-preview]");
  const cancel = form.querySelector("[data-cancel]");
  let revision;
  let busy = false;
  const setBusy = (value) => {
    busy = input.disabled = cancel.disabled = value;
    save.disabled = value || !revision;
  };
  open.onclick = () => dialog.showModal();
  cancel.onclick = () => dialog.close();
  dialog.addEventListener("cancel", (event) => {
    if (busy) event.preventDefault();
  });
  const previewArchive = async () => {
    revision = undefined;
    retry.hidden = preview.hidden = true;
    preview.replaceChildren();
    status.textContent = "";
    const file = input.files[0];
    if (!file) { setBusy(false); return; }
    setBusy(true);
    status.textContent = `正在预览 ${file.name}…`;
    try {
      const result = await sendArchive(file);
      for (const q of result.questions) {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = `${q.replacing ? "更新" : "新增"} · ${q.title}`;
        const metadata = document.createElement("p");
        metadata.textContent = `${q.id} · ${q.category} · ${q.stage}`;
        const body = document.createElement("pre");
        body.textContent = q.body;
        details.open = result.questions.length === 1;
        details.append(summary, metadata, body);
        preview.append(details);
      }
      revision = result.revision;
      preview.hidden = false;
      status.textContent = `已选 ${file.name}，识别到 ${result.questions.length} 道题和 ${result.images} 张包内配图。`;
    } catch (error) {
      status.textContent = `预览 ${file.name} 失败。 ${error.message}`;
      retry.hidden = false;
    } finally { setBusy(false); }
  };
  input.onchange = retry.onclick = previewArchive;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy || !revision) return;
    setBusy(true);
    status.textContent = "正在保存问答…";
    try {
      const result = await sendArchive(input.files[0], revision);
      history.replaceState(null, "", docHref(result.questions[0].id));
      location.reload();
    } catch (error) {
      status.textContent = `导入失败。 ${error.message}`;
      revision = undefined;
      retry.hidden = false;
      setBusy(false);
    }
  };
}
