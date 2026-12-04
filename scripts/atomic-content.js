import { randomUUID } from "node:crypto";
import { link, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export async function atomicWrite(path, data, replace) {
  const directory = dirname(path);
  if (await realpath(directory) !== directory) throw new Error("内容目录无效。");
  const temp = join(directory, ".content-write-" + randomUUID());
  try {
    const mode = replace ? (await stat(path)).mode & 0o777 : 0o644;
    await writeFile(temp, data, { flag: "wx", mode });
    if (replace) await rename(temp, path);
    else await link(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}
