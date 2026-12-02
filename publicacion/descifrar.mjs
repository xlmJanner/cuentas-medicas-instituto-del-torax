function bytesBase64(encoded) {
  return Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
}

export async function descifrarPaquete(paquete, invitacion, api = globalThis.crypto) {
  if (!/^[a-zA-Z0-9_-]{43}$/.test(invitacion || "")) throw Error("Invitación no válida.");
  const params = { name: "ECDH", namedCurve: "P-256" };
  const recipient = await api.subtle.importKey("jwk", { ...paquete.recipient, d: invitacion }, params, false, ["deriveBits"]);
  const sender = await api.subtle.importKey("jwk", paquete.sender, params, false, []);
  const bits = await api.subtle.deriveBits({ name: "ECDH", public: sender }, recipient, 256);
  const material = await api.subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"]);
  const aes = await api.subtle.deriveKey({
    name: "HKDF", hash: "SHA-256", salt: bytesBase64(paquete.salt),
    info: new TextEncoder().encode("Instituto del Torax | Cuentas Medicas | v1")
  }, material, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const page = await api.subtle.decrypt({ name: "AES-GCM", iv: bytesBase64(paquete.iv) }, aes, bytesBase64(paquete.ciphertext));
  return new TextDecoder("utf-8", { fatal: true }).decode(page);
}
