import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { idPattern } from "../content-links.js";

export const defaultRatingsFile = "private/shared-ratings.json";

const isScore = (value) => Number.isInteger(value) && value >= 1 && value <= 5;
const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);

export function ratingsMiddleware(file, getIds) {
  async function readRatings() {
    const raw = await readFile(file, "utf8").catch((error) => {
      if (error.code === "ENOENT") return "{}";
      throw error;
    });
    const data = JSON.parse(raw);
    if (!isObject(data) || Object.entries(data).some(([id, score]) => !idPattern.test(id) || !isScore(score)))
      throw new Error("服务器评分文件格式无效。");
    return new Map(Object.entries(data));
  }

  let writes = Promise.resolve();
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    if (req.method === "GET") {
      await writes;
      return res.end(JSON.stringify(Object.fromEntries(await readRatings())));
    }
    if (req.method !== "POST") return res.writeHead(405, { Allow: "GET, POST" }).end();
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) return res.writeHead(415).end();

    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      body += chunk;
      if (body.length > 128 * 1024) return res.writeHead(413).end();
    }
    let input;
    try { input = JSON.parse(body); }
    catch { return res.writeHead(400).end(); }
    if (!isObject(input)) return res.writeHead(400).end();
    const imported = isObject(input.import) ? Object.entries(input.import) : null;
    if (imported) {
      if (imported.some(([id, score]) => !idPattern.test(id) || !isScore(score))) return res.writeHead(400).end();
    } else if (typeof input.id !== "string" || !idPattern.test(input.id) ||
      !(input.score === 0 || isScore(input.score))) return res.writeHead(400).end();

    const ids = await getIds();
    if (!imported && !ids.has(input.id)) return res.writeHead(400).end();

    const write = writes.then(async () => {
      const ratings = await readRatings();
      if (imported) {
        for (const [id, score] of imported) {
          if (ids.has(id) && !ratings.has(id)) ratings.set(id, score);
        }
      } else if (input.score === 0) ratings.delete(input.id);
      else ratings.set(input.id, input.score);

      const json = JSON.stringify(Object.fromEntries(ratings), [...ratings.keys()].sort(), 2);
      await mkdir(dirname(file), { recursive: true, mode: 0o700 });
      const temp = file + "." + randomUUID() + ".tmp";
      try {
        await writeFile(temp, json + "\n", { flag: "wx", mode: 0o600, flush: true });
        await rename(temp, file);
      } finally {
        await rm(temp, { force: true });
      }
      return json;
    });
    writes = write.catch(() => {});
    res.end(await write);
  };
}
