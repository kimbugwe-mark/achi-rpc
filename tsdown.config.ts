import { defineConfig } from "tsdown";

export default defineConfig([
  {
    entry: {
      "node/index": "./src/index.ts",
    },
    platform: "node",
    format: ["esm", "cjs"],
    target: "node18",
    outDir: "dist",
    dts: true,
    exports: false,
    clean: true,
    fixedExtension: true,
    cjsDefault: true,
    sourcemap: true,
    minify: true,
    tsconfig: "./tsconfig.node.json",
    alias: {
      "@RPCInstance": "./src/node/function.node.ts",
    },
  },
  {
    entry: {
      "browser/index": "./src/index.ts",
    },
    platform: "browser",
    format: ["esm", "iife"],
    globalName: "AchiRPC",
    target: "es2020",
    outDir: "dist",
    dts: true,
    exports: false,
    clean: true,
    fixedExtension: true,
    sourcemap: true,
    minify: true,
    tsconfig: "./tsconfig.browser.json",
    alias: {
      "@RPCInstance": "./src/browser/function.browser.ts",
    },
  },
]);
