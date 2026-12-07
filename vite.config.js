import { defineConfig } from "vite";
import { questionEditor } from "./scripts/question-editor.js";
import { contentBundles } from "./scripts/content-bundles.js";

export default defineConfig({
  plugins: [contentBundles(), questionEditor()],
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/*.{crt,pem}",
        "**/{.git,.agents,.codex,.aws,private,inbox,sources,raw,maintenance}/**",
      ],
    },
    watch: {
      ignored: ["**/{.git,.agents,.codex,.aws,private,inbox,sources,raw,maintenance}/**"],
    },
  },
  build: { chunkSizeWarningLimit: 1500 },
});
