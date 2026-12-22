import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "local-only",
      apply: "build",
      transformIndexHtml(_html, ctx) {
        // Fetch the optional modules as static assets during page load. Do not execute
        // either library until it is needed. Vite's development HMR uses a WebSocket.
        const extras = Object.values(ctx.bundle ?? {}).filter(
          (asset) => asset.type === "chunk" && asset.isDynamicEntry,
        );
        return [
          {
            tag: "meta",
            attrs: {
              "http-equiv": "Content-Security-Policy",
              content:
                "default-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
            },
            injectTo: "head-prepend" as const,
          },
          ...extras.map((asset) => ({
            tag: "link",
            attrs: {
              rel: "modulepreload",
              href: "./" + asset.fileName,
              crossorigin: "",
            },
            injectTo: "head" as const,
          })),
        ];
      },
    },
  ],
  build: { modulePreload: { polyfill: false } },
});
