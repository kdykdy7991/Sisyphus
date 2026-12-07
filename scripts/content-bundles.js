import { relative, sep } from "node:path";
import { bodyRevision, content, documentTypes, privateDirs } from "./content-files.js";

const catalogId = "virtual:study-catalog";
const bundlePrefix = "virtual:study-bodies/";
const bundleLimit = 96 * 1024;

async function catalog(root) {
  const entries = [];
  const bundles = [];
  for (const type of documentTypes) {
    let current;
    let bytes = 0;
    for await (const { meta, body } of content(root, [type])) {
      const length = Buffer.byteLength(body);
      // A long article gets a bundle of its own.
      if (!current || bytes + length > bundleLimit) {
        current = Object.create(null);
        bundles.push(current);
        bytes = 0;
      }
      current[meta.id] = body;
      bytes += length;
      entries.push({ ...meta, bundle: bundles.length - 1, bodyRevision: bodyRevision(body) });
    }
  }
  return { entries, bundles };
}

export function contentBundles() {
  let root;
  let snapshot;
  return {
    name: "study-content-bundles",
    configResolved(config) { root = config.root; },
    resolveId(id) {
      if (id === catalogId || id.startsWith(bundlePrefix)) return "\0" + id;
    },
    async load(id) {
      if (id !== "\0" + catalogId && !id.startsWith("\0" + bundlePrefix)) return;
      const { entries, bundles } = await (snapshot ??= catalog(root));
      let code;
      if (id === "\0" + catalogId) {
        const imports = bundles.map((_, index) => `() => import(${JSON.stringify(bundlePrefix + index)})`);
        code = `export const entries = ${JSON.stringify(entries)}; export const bundles = [${imports}];`;
      } else {
        const bundle = bundles[Number(id.slice(bundlePrefix.length + 1))];
        if (!bundle) throw new Error("正文目录已更新，请刷新页面。");
        code = `export default ${JSON.stringify(bundle)};`;
      }
      return { code, map: { mappings: "" } };
    },
    configureServer(server) {
      server.watcher.on("all", (_event, file) => {
        const [directory, type, ...parts] = relative(root, file).split(sep);
        if (directory !== "content" || !documentTypes.includes(type) || !file.endsWith(".md") ||
          parts.some((part) => part.startsWith(".") || privateDirs.has(part))) return;
        const previous = snapshot;
        snapshot = undefined;
        const ids = [catalogId, ...Array.from(server.moduleGraph.idToModuleMap.keys())
          .filter((id) => id.startsWith("\0" + bundlePrefix)).map((id) => id.slice(1))];
        for (const id of ids) {
          const module = server.moduleGraph.getModuleById("\0" + id);
          if (module) server.moduleGraph.invalidateModule(module);
        }
        if (previous && type !== "question") server.ws.send({ type: "full-reload" });
      });
    },
  };
}
