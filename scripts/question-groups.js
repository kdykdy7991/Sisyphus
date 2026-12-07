import { createHash, randomUUID } from "node:crypto";
import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { atomicWrite } from "./atomic-content.js";

export const groupActions = new Set(["track-create", "track-rename", "track-delete", "question-groups"]);

export class QuestionGroupError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readGroupsFile(path) {
  if (await realpath(path) !== path) throw new Error("编排文件路径无效。");
  return readFile(path, "utf8");
}

async function groupFiles(root) {
  return Promise.all(["tracks", "projects"].map(async (name) => {
    const path = join(root, name + ".json");
    const raw = await readGroupsFile(path);
    return { name, path, raw, groups: JSON.parse(raw) };
  }));
}

function snapshot(files) {
  return {
    tracks: files[0].groups,
    projects: files[1].groups,
    revision: createHash("sha256").update(JSON.stringify(files.map(({ raw }) => raw))).digest("hex"),
  };
}

export async function questionGroups(root) {
  return snapshot(await groupFiles(root));
}

function selectedGroups(ids, groups, tracksOnly = false) {
  if (!Array.isArray(ids) || ids.some((id) =>
    typeof id !== "string" || !Object.hasOwn(groups, id) || (tracksOnly && groups[id].mergedInto)))
    throw new QuestionGroupError(400, "请选择列表中的专题和简历项目。");
  return new Set(ids);
}

function updateMembership(groups, selected, id) {
  for (const [key, group] of Object.entries(groups)) {
    const belongs = selected.has(group.mergedInto || key);
    if (!belongs && group.questions.includes(id)) group.questions = group.questions.filter((question) => question !== id);
    if (belongs && !group.mergedInto && !group.questions.includes(id)) group.questions.push(id);
  }
}

export async function editQuestionGroups(root, input) {
  const files = await groupFiles(root);
  const { tracks, projects, revision } = snapshot(files);
  if (input.revision !== revision) throw new QuestionGroupError(409, "专题或项目编排已更新，请刷新页面后重试。");

  const { action, id } = input;
  let trackId = id;
  if (action === "question-groups") {
    const selectedTracks = selectedGroups(input.tracks, tracks, true);
    const selectedProjects = selectedGroups(input.projects, projects);
    updateMembership(tracks, selectedTracks, id);
    updateMembership(projects, selectedProjects, id);
  } else {
    if (action !== "track-create" && (id === "other" || !Object.hasOwn(tracks, id) || tracks[id].mergedInto))
      throw new QuestionGroupError(404, "找不到这个专题。");
    if (action === "track-delete") {
      delete tracks[id];
      for (const [alias, group] of Object.entries(tracks)) if (group.mergedInto === id) delete tracks[alias];
    } else {
      const title = typeof input.title === "string" ? input.title.trim() : "";
      if (!title || title.length > 80 || /[\r\n]/.test(title))
        throw new QuestionGroupError(422, "请输入 1 至 80 字的单行专题名称。");
      if (title === "其他技术问题" || Object.entries(tracks).some(([key, group]) =>
        (action === "track-create" || key !== id) && !group.mergedInto && group.title === title))
        throw new QuestionGroupError(409, "已有同名专题。");
      if (action === "track-create") {
        trackId = "track-" + randomUUID();
        tracks[trackId] = { title, questions: [] };
      } else {
        tracks[id].title = title;
      }
    }
  }

  const applied = [];
  try {
    for (const file of files) {
      if (JSON.stringify(file.groups) === JSON.stringify(JSON.parse(file.raw))) continue;
      const updated = JSON.stringify(file.groups, null, 2) + "\n";
      if (await readGroupsFile(file.path) !== file.raw)
        throw new QuestionGroupError(409, "编排文件已更新，请刷新页面后重试。");
      await atomicWrite(file.path, updated, true);
      applied.push({ ...file, updated });
    }
  } catch (error) {
    const rollbackErrors = [];
    for (const file of applied.reverse()) {
      try {
        if (await readGroupsFile(file.path) !== file.updated) throw new Error("编排文件在回退前已更新。");
        await atomicWrite(file.path, file.raw, true);
      } catch (failure) { rollbackErrors.push(failure); }
    }
    if (rollbackErrors.length) throw new AggregateError([error, ...rollbackErrors], "题库编排未能完整回退。");
    throw error;
  }
  return { id: trackId };
}
