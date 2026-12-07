const dialogActions = `<p role="status" aria-live="polite"></p>
  <div class="question-editor-actions">
    <button type="button" class="mode-button" data-close>取消</button>
    <button type="submit" class="mode-button">保存</button>
  </div>`;

export const trackEditorControl = `<button type="button" class="mode-button" data-open-tracks>管理专题</button>
  <dialog class="question-editor" aria-labelledby="track-editor-title" data-track-editor>
    <form>
      <h2 id="track-editor-title">管理专题</h2>
      <label>专题<select name="track"></select></label>
      <label>专题名称<input type="text" name="title" maxlength="80" required></label>
      <div><button type="button" class="mode-button" data-delete-track hidden>删除专题</button></div>
      ${dialogActions}
    </form>
  </dialog>`;

export const questionGroupsControl = `<button type="button" class="mode-button" data-open-groups>归类与项目</button>`;
export const questionGroupsDialog = `<dialog class="question-editor" aria-labelledby="question-groups-title" data-question-groups>
    <form>
      <h2 id="question-groups-title">归类与项目</h2>
      <fieldset class="question-group-options" data-tracks><legend>技术专题</legend></fieldset>
      <fieldset class="question-group-options" data-projects><legend>简历项目</legend></fieldset>
      <p data-followup-help hidden>追问仍会随主问题出现在其所属列表中。</p>
      ${dialogActions}
    </form>
  </dialog>`;

export async function editQuestion(id, fields) {
  const res = await fetch("/__question-editor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, ...fields }),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok || !result) throw new Error(result?.message || "无法连接编辑服务。");
  return result;
}

function mountDialog(dialog, revision) {
  const form = dialog.querySelector("form");
  const status = form.querySelector('[role="status"]');
  const controls = form.querySelectorAll("button, select, input");
  let busy = false;
  form.querySelector("[data-close]").onclick = () => dialog.close();
  dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  dialog.addEventListener("close", () => { status.textContent = ""; });
  return async (id, fields, saved) => {
    if (busy) return;
    busy = true;
    for (const control of controls) control.disabled = true;
    status.textContent = "正在保存…";
    try {
      saved(await editQuestion(id, { ...fields, revision }));
    } catch (error) {
      status.textContent = error.message;
      for (const control of controls) control.disabled = false;
      busy = false;
    }
  };
}

export function mountTrackEditor(root, tracks, revision, currentTrackId) {
  const open = root.querySelector("[data-open-tracks]");
  if (!open) return;
  const dialog = root.querySelector("[data-track-editor]");
  const form = dialog.querySelector("form");
  const { track, title } = form.elements;
  const remove = form.querySelector("[data-delete-track]");
  track.add(new Option("新增专题", ""));
  for (const [id, group] of Object.entries(tracks)) track.add(new Option(group.title, id));
  const save = mountDialog(dialog, revision);
  const selectTrack = () => {
    title.value = tracks[track.value]?.title || "";
    remove.hidden = !track.value;
  };
  const openTrack = (id) => {
    history.replaceState(null, "", "#/track/" + id);
    location.reload();
  };
  open.onclick = () => {
    track.value = Object.hasOwn(tracks, currentTrackId) ? currentTrackId : "";
    selectTrack();
    dialog.showModal();
  };
  track.onchange = selectTrack;
  form.onsubmit = (event) => {
    event.preventDefault();
    const id = track.value || undefined;
    return save(id, { action: id ? "track-rename" : "track-create", title: title.value },
      (result) => openTrack(result.id));
  };
  remove.onclick = () => {
    if (confirm(`删除专题「${tracks[track.value].title}」？专题中的题目仍可在「全部问答」中查看。`))
      return save(track.value, { action: "track-delete" }, () => openTrack("other"));
  };
}

export function mountQuestionGroups(root, question, tracks, projects, revision) {
  const open = root.querySelector("[data-open-groups]");
  if (!open) return;
  const dialog = root.querySelector("[data-question-groups]");
  const form = dialog.querySelector("form");
  for (const [name, groups] of Object.entries({ tracks, projects })) {
    const fieldset = form.querySelector("[data-" + name + "]");
    for (const [id, group] of Object.entries(groups)) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = name;
      input.value = id;
      input.defaultChecked = group.questions.includes(question.id);
      label.append(input, group.title);
      fieldset.append(label);
    }
    if (!Object.keys(groups).length) {
      const empty = document.createElement("p");
      empty.textContent = name === "tracks" ? "暂无专题。请先在「知识点」中新建专题。" : "暂无简历项目。";
      fieldset.append(empty);
    }
  }
  form.querySelector("[data-followup-help]").hidden = !question.parent;
  const save = mountDialog(dialog, revision);
  open.onclick = () => {
    form.reset();
    dialog.showModal();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const selected = new FormData(form);
    return save(question.id, { action: "question-groups", tracks: selected.getAll("tracks"),
      projects: selected.getAll("projects") }, () => location.reload());
  };
}
