// Ejecutar con Node 20 o posterior. El proceso solo necesita la clave pública.
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const root = new URL("./", import.meta.url);
const read = path => readFile(new URL(path, root), "utf8");
const b64 = value => Buffer.from(value).toString("base64");
const crypto = webcrypto;

export async function integrarAplicacion() {
  let html = await read("index.html");
  const css = await read("style.css");
  const icon = "data:image/svg+xml;base64," + b64(await read("marca.svg"));
  const paths = Array.from(html.matchAll(/<script defer src="\.\/([^"]+)"><\/script>/g), match => match[1]);
  assert.deepEqual(paths, ["engine.js", "files.js", "app.js"]);
  html = html.replace(/<script defer src="\.\/[^"]+"><\/script>/g, "");
  html = html.replace('<link rel="stylesheet" href="./style.css">', () => "<style>" + css + "</style>");
  html = html.replace('href="./marca.svg"', () => 'href="' + icon + '"');
  const scripts = await Promise.all(paths.map(async path =>
    "<script>\n" + (await read(path)).replace(/<\/script/gi, "<\\/script") + "\n</script>"
  ));
  return html.replace("</body>", () => scripts.join("\n") + "\n</body>");
}

function publicJwk(jwk) {
  return { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y };
}

export async function cifrar(html, recipient) {
  const alg = { name: "ECDH", namedCurve: "P-256" };
  const publicKey = await crypto.subtle.importKey("jwk", publicJwk(recipient), alg, false, []);
  const ephemeral = await crypto.subtle.generateKey(alg, true, ["deriveBits"]);
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: publicKey }, ephemeral.privateKey, 256);
  const material = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const info = new TextEncoder().encode("Instituto del Torax | Cuentas Medicas | v1");
  const aes = await crypto.subtle.deriveKey({ name: "HKDF", salt, info, hash: "SHA-256" },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, new TextEncoder().encode(html));
  return {
    version: 1, recipient: publicJwk(recipient),
    sender: publicJwk(await crypto.subtle.exportKey("jwk", ephemeral.publicKey)),
    salt: b64(salt), iv: b64(iv), ciphertext: b64(ciphertext)
  };
}

export async function compilar() {
  const recipient = JSON.parse(await read("publicacion/clave-publica.json"));
  assert.ok(!Object.hasOwn(recipient, "d"), "El archivo de compilación debe contener solo la clave pública.");
  const envelope = await cifrar(await integrarAplicacion(), recipient);
  const icon = "data:image/svg+xml;base64," + b64(await read("marca.svg"));
  const shell = (await read("publicacion/entrada.html")).replaceAll("MARCA_INTEGRADA", icon)
    .replace("PAQUETE_CIFRADO", () => JSON.stringify(envelope));
  const client = await read("publicacion/descifrar.mjs");
  const output = shell.replace("/* MODULO_DESCIFRADO */", () => client);
  await mkdir(new URL("salida/", root), { recursive: true });
  await writeFile(new URL("salida/index.html", root), output, "utf8");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await compilar();
  console.log("Publicación preparada en salida/index.html.");
}
