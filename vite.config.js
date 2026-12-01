import { defineConfig } from "vite";
import { questionEditor } from "./scripts/question-editor.js";

export default defineConfig({
  plugins: [questionEditor()],
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/*.{crt,pem}",
        "**/{.git,.agents,.codex,.aws,private,inbox,sources,raw,maintenance}/**",
      ],
    },
  },
  build: { chunkSizeWarningLimit: 1500 },
});
