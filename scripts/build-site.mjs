import { copyFile, mkdir, writeFile } from "node:fs/promises";

const destination = new URL("../dist/server/", import.meta.url);
const metadata = new URL("../dist/.openai/", import.meta.url);
await mkdir(destination, { recursive: true });
await mkdir(metadata, { recursive: true });
await copyFile(new URL("../.openai/hosting.json", import.meta.url), new URL("hosting.json", metadata));
await copyFile(new URL("../worker/index.js", import.meta.url), new URL("index.js", destination));
await writeFile(new URL("wrangler.json", destination), JSON.stringify({
  name: "shici-wordbook",
  main: "index.js",
  compatibility_date: "2026-11-30",
  assets: { directory: "../client", binding: "ASSETS" },
}, null, 2) + "\n");
