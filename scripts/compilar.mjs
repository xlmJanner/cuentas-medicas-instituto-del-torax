import {mkdir,cp} from "node:fs/promises";
const root=new URL("../",import.meta.url);
for(const d of ["dist/server/","dist/.openai/"])await mkdir(new URL(d,root),{recursive:true});
await cp(new URL("server/cuentas.mjs",root),new URL("dist/server/index.js",root));
await cp(new URL(".openai/hosting.json",root),new URL("dist/.openai/hosting.json",root));
