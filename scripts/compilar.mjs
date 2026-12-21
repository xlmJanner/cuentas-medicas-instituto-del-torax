import {mkdir,cp,readFile,writeFile} from "node:fs/promises";
const root=new URL("../",import.meta.url);
for(const d of ["dist/server/","dist/.openai/"])await mkdir(new URL(d,root),{recursive:true});
const files=["proteccion","gestion","conversaciones","cuentas"];
await writeFile(new URL("dist/server/index.js",root),(await Promise.all(files.map(f=>readFile(new URL("server/"+f+".mjs",root),"utf8")))).join("\n"));
await cp(new URL(".openai/hosting.json",root),new URL("dist/.openai/hosting.json",root));
