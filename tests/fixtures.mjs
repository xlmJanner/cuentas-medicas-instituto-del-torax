import { DatabaseSync } from "node:sqlite";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
export const testToken = "Q".repeat(43);
export async function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(await readFile(new URL("../drizzle/0000_usuarios.sql",import.meta.url),"utf8"));
  db.exec(await readFile(new URL("../drizzle/0001_acceso.sql",import.meta.url),"utf8"));
  function prepared(sql,params=[]) {
    const statement=db.prepare(sql);
    return { bind:(...values)=>prepared(sql,values),
      first:async()=>statement.get(...params) || null,
      all:async()=>({results:statement.all(...params)}),
      run:async()=>({meta:{changes:statement.run(...params).changes}})
    };
  }
  const env={ DB:{prepare:prepared},PORTAL_OWNER_EMAIL:"propietario@example.test",PORTAL_ENTRY_SHA256:createHash("sha256").update(testToken).digest("hex")};
  const code=await readFile(new URL("../dist/server/index.js",import.meta.url),"utf8");
  const {default:worker}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
  env.PORTAL_ACTIVACION_HASH=createHash("sha256").update(testToken).digest("hex");env.PORTAL_PEPPER="solo-pruebas";return {env,db,worker};
}
