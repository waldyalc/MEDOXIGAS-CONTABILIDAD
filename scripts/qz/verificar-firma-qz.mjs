#!/usr/bin/env node
/**
 * Verificación operativa del carril de firma QZ Tray.
 *
 * Comprueba, sin imprimir secretos:
 *   1. Que `QZ_PRIVATE_KEY_B64` existe y decodifica a un PEM de llave privada.
 *   2. Que la llave privada corresponde al certificado público committed
 *      (`src/lib/pos/qz-certificado.ts` / `public/qz-caja/override.crt`).
 *   3. Que una firma RSA-SHA512 producida con la llave verifica contra el cert.
 *   4. Opcionalmente (`--http <base>`), que `GET /api/qz/certificado` responde
 *      200 con el mismo PEM.
 *
 * Uso:
 *   node scripts/qz/verificar-firma-qz.mjs
 *   node scripts/qz/verificar-firma-qz.mjs --http http://localhost:3010
 *
 * Nunca imprime la llave ni la firma completa.
 */
import crypto from "node:crypto";
import { readFileSync } from "node:fs";

function escribir(mensaje) {
  process.stdout.write(`${mensaje}\n`);
}

function fallar(mensaje) {
  console.error(`FALLA: ${mensaje}`);
  process.exit(1);
}

const b64 = process.env.QZ_PRIVATE_KEY_B64?.trim();
if (!b64) {
  fallar(
    "QZ_PRIVATE_KEY_B64 no está en el entorno. Carga `.env.local` antes (set -a; . .env.local; set +a) o agrégala.",
  );
}

const pem = Buffer.from(b64, "base64").toString("utf8");
if (!pem.includes("-----BEGIN PRIVATE KEY-----")) fallar("QZ_PRIVATE_KEY_B64 no decodifica a una llave privada PEM.");
escribir("1. llave privada decodifica correctamente desde base64");

const cert = readFileSync("public/qz-caja/override.crt", "utf8");
const solicitudPrueba = `{"call":"printers.getDefault","timestamp":${Date.now()}}`;
const firma = crypto.sign("sha512", Buffer.from(solicitudPrueba, "utf8"), pem).toString("base64");
if (!crypto.verify("sha512", Buffer.from(solicitudPrueba, "utf8"), cert, Buffer.from(firma, "base64"))) {
  fallar(
    "la firma producida con la llave NO verifica contra public/qz-caja/override.crt: la llave y el certificado no son pareja.",
  );
}
escribir("2. la llave privada corresponde al certificado committed (firma verificada)");

const x509 = new crypto.X509Certificate(cert);
const expira = new Date(x509.validTo);
const diasRestantes = Math.floor((expira.getTime() - Date.now()) / 86_400_000);
escribir(`3. certificado vigente hasta ${x509.validTo} (${diasRestantes} días restantes)`);
if (diasRestantes < 90) console.error("AVISO: quedan menos de 90 días de vigencia; programa la renovación.");

const indiceHttp = process.argv.indexOf("--http");
if (indiceHttp !== -1) {
  const base = process.argv[indiceHttp + 1];
  if (!base) fallar("--http requiere la URL base, ej. http://localhost:3010");
  const respuesta = await fetch(`${base.replace(/\/$/, "")}/api/qz/certificado`, { cache: "no-store" });
  if (!respuesta.ok) fallar(`GET /api/qz/certificado respondió HTTP ${respuesta.status}`);
  const servido = (await respuesta.text()).trim();
  if (servido !== cert.trim()) fallar("el certificado servido por /api/qz/certificado NO coincide con override.crt");
  escribir("4. GET /api/qz/certificado sirve exactamente el mismo PEM");
}

escribir("OK: carril de firma QZ verificado.");
