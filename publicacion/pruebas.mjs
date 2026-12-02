import assert from "node:assert/strict";
import { test } from "node:test";
import { webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { cifrar, integrarAplicacion } from "../compilar.mjs";
import E from "../engine.js";
import F from "../files.js";

const template = await readFile(new URL("./entrada.html", import.meta.url), "utf8");
const runtime = template.match(/<script>\s*([\s\S]+?)<\/script>/)[1];
const pair = await webcrypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const pub = await webcrypto.subtle.exportKey("jwk", pair.publicKey);
const privateKey = await webcrypto.subtle.exportKey("jwk", pair.privateKey);
const html = await integrarAplicacion();
const envelope = await cifrar(html, pub);

async function visitar(fragment, paquete = envelope) {
  const nodes = Object.fromEntries(["paquete","entrada","contenedor","estado","mensaje"].map(id => [
    id, { hidden: false, replaceChildren() {}, append(node) { this.frame = node; } },
  ]));
  nodes.paquete.textContent = JSON.stringify(paquete);
  let apertura;
  const context = {
    crypto: webcrypto, window: { crypto: webcrypto }, URLSearchParams, Uint8Array, TextEncoder, Blob, URL, atob,
    location: { hash: fragment },
    document: { getElementById: id => nodes[id], createElement: () => ({}) },
    addEventListener(event, action) { if (event === "hashchange") apertura = action; },
  };
  // Abrir una sola vez con el mismo manejador que usa la página.
  runInNewContext(runtime.replace(/\n\s*abrir\(\);\s*\n\s*\}\)\(\);/, "\n})();"), context);
  await apertura();
  return nodes;
}

test("El vínculo correcto abre el HTML íntegro con sus estilos y programas", async () => {
  const nodes = await visitar("#acceso=" + privateKey.d);
  assert.equal(nodes.contenedor.hidden, false);
  const response = await fetch(nodes.contenedor.frame.src);
  assert.equal(await response.text(), html);
  URL.revokeObjectURL(nodes.contenedor.frame.src);
  assert.ok(!html.includes('<script defer src="./'));
  assert.ok(!JSON.stringify(envelope).includes(privateKey.d));
});

test("La dirección base, un vínculo incorrecto y un paquete alterado quedan cerrados", async () => {
  const corrupt = {...envelope, ciphertext: (envelope.ciphertext[0] === "A" ? "B" : "A") + envelope.ciphertext.slice(1)};
  for (const [fragment, pack] of [["", envelope], ["#acceso=incompleto", envelope], ["#acceso="+"A".repeat(43), envelope], ["#acceso=" + privateKey.d, corrupt]]) {
    const nodes = await visitar(fragment, pack);
    assert.equal(nodes.contenedor.hidden, true);
    assert.equal(nodes.contenedor.frame, undefined);
  }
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
