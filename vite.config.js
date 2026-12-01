import { defineConfig } from "vite";

export default defineConfig({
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
