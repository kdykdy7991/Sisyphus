// Optional browser pass for trusted generated SVGs, independent of the site.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
const folder = resolve(process.argv[2] || "local-test/steering/trial");
const files = readdirSync(folder).filter((n) => n.endsWith(".svg"));
if (!files.length) throw Error("No SVG files");
const b = await chromium.launch();
try {
  const page = await b.newPage({
    locale: "zh-CN",
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  await page.route("**/*", (r) => r.abort());
  for (const file of files)
    for (const width of [360, 640, 1280]) {
      const src = readFileSync(resolve(folder, file), "utf8");
      await page.setViewportSize({ width, height: 1600 });
      await page.setContent(
        "<style>body{margin:0}svg{display:block;width:100%;height:auto}</style>" +
          src,
      );
      const errors = await page.evaluate(async () => {
        await document.fonts.ready;
        const canvas = document.querySelector("svg").getBoundingClientRect();
        const seen = [],
          errors = [];
        for (const el of document.querySelectorAll("text")) {
          const r = el.getBoundingClientRect();
          if (
            r.left < 0 ||
            r.top < 0 ||
            r.right > canvas.right ||
            r.bottom > canvas.bottom
          )
            errors.push(el.textContent);
          for (const [s, name] of seen)
            if (
              Math.min(r.right, s.right) > Math.max(r.left, s.left) &&
              Math.min(r.bottom, s.bottom) > Math.max(r.top, s.top)
            )
              errors.push([name, el.textContent]);
          seen.push([r, el.textContent]);
        }
        return errors;
      });
      await page.setContent(
        '<body style="margin:0"><img style="display:block;width:100%" src="data:image/svg+xml;base64,' +
          Buffer.from(src).toString("base64") +
          '">',
      );
      await page.locator("img").evaluate((el) => el.decode());
      await page
        .locator("img")
        .screenshot({
          path: resolve(folder, file + "." + width + ".browser.png"),
        });
      if (errors.length) {
        console.error(file, width, errors);
        process.exitCode = 1;
      }
    }
} finally {
  await b.close();
}
