import { createHash } from "node:crypto";
import { readdir, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";

export const documentTypes = ["knowledge", "question", "record", "reference"];
export const privateDirs = new Set(["private", "inbox", "sources", "raw", "maintenance"]);
export const bodyRevision = (body) => createHash("sha256").update(body).digest("hex");

async function* documents(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory() && !privateDirs.has(entry.name)) yield* documents(path);
    if (entry.isFile() && entry.name.endsWith(".md")) {
      const raw = await readFile(path, "utf8");
      const newline = raw.indexOf("\n");
      yield { path, raw, meta: JSON.parse(raw.slice(0, newline)), body: raw.slice(newline + 1) };
    }
  }
}

export async function* content(root, types = documentTypes) {
  for (const type of types) {
    const directory = join(root, "content", type);
    if (await realpath(directory) !== directory) continue;
    yield* documents(directory);
  }
}
