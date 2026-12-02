import { mkdir, readFile, writeFile, readdir, cp } from "node:fs/promises";
const root = new URL("../", import.meta.url);
const read = file => readFile(new URL(file, root), "utf8");
const content = {};
for (const name of (await readdir(new URL("web/", root))).sort()) {
  content[name] = await read("web/" + name);
}
const server = await read("server/worker.mjs");
const marker = "/* RECURSOS DEL PORTAL */ {}";
if (!server.includes(marker)) throw new Error("Falta el punto de integración del portal.");
await mkdir(new URL("dist/server/", root), { recursive:true });
await mkdir(new URL("dist/.openai/", root), { recursive:true });
await cp(new URL(".openai/hosting.json", root), new URL("dist/.openai/hosting.json", root));
await writeFile(new URL("dist/server/index.js", root), server.replace(marker, () => JSON.stringify(content)));
console.log("Portal compilado.");
