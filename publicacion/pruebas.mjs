import assert from "node:assert/strict";
import { test } from "node:test";
import { webcrypto } from "node:crypto";
import { descifrarPaquete } from "./descifrar.mjs";
import { cifrar, integrarAplicacion } from "../compilar.mjs";
import E from "../engine.js";
import F from "../files.js";

const pair = await webcrypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const pub = await webcrypto.subtle.exportKey("jwk", pair.publicKey);
const privateKey = await webcrypto.subtle.exportKey("jwk", pair.privateKey);
const html = await integrarAplicacion();
const envelope = await cifrar(html, pub);

test("La invitación abre el HTML íntegro y conserva las dependencias locales", async () => {
  assert.equal(await descifrarPaquete(envelope, privateKey.d, webcrypto), html);
  assert.ok(!html.includes('<script defer src="./'));
  assert.ok(!JSON.stringify(envelope).includes(privateKey.d));
});

test("Se rechazan claves ausentes, incorrectas y publicaciones alteradas", async () => {
  const other = await webcrypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const unrelated = (await webcrypto.subtle.exportKey("jwk", other.privateKey)).d;
  for (const key of ["", "incompleto", unrelated]) {
    await assert.rejects(descifrarPaquete(envelope, key, webcrypto));
  }
  const corrupted = { ...envelope, ciphertext: (envelope.ciphertext[0] === "A" ? "B" : "A") + envelope.ciphertext.slice(1) };
  await assert.rejects(descifrarPaquete(corrupted, privateKey.d, webcrypto));
});

test("El cruce distingue presencia y diferencias y conserva identificadores como texto", () => {
  const bases = E.demoBases();
  const items = E.reconcile(bases, E.suggest(bases));
  assert.deepEqual(E.counts(items), {both:8,onlyA:4,onlyB:2,different:3,review:0});
  assert.equal(E.matchesRows(bases[0], 0, "DEMO-0002").length, 1);
  const rows = F.parseCSV('Documento;Factura\r\n001;A\r\n1;B\r\n001;C\r\n;D');
  const b = E.makeBase(rows, "Ejemplo");
  assert.deepEqual(E.auditRows(b,0,"duplicate").map(r=>r.n), [2,4]);
  assert.deepEqual(E.auditRows(b,0,"missing").map(r=>r.n), [5]);
});
