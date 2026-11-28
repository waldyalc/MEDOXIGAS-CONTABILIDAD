import type { pkcs12, pki } from "node-forge";
import forge from "node-forge";

import { leerMetadatosCertificado } from "./firma";
import type { MetadatosCertificado } from "./tipos";
import { createPublicKey, X509Certificate } from "node:crypto";

export interface CertificadoPkcs12Leido {
  clavePrivadaPem: string;
  certificadoPem: string;
  cadenaCertificadosPem: string[];
  metadatos: MetadatosCertificado;
}

function oidRequerido(nombre: string): string {
  const oid = forge.pki.oids[nombre];
  if (!oid) throw new Error(`node-forge no expone el OID PKCS#12 requerido: ${nombre}`);
  return oid;
}

const OID_PKCS8_SHROUDED_KEY_BAG = oidRequerido("pkcs8ShroudedKeyBag");
const OID_KEY_BAG = oidRequerido("keyBag");
const OID_CERT_BAG = oidRequerido("certBag");

function normalizarPem(pem: string): string {
  return `${pem.replace(/\r\n/g, "\n").trimEnd()}\n`;
}

function esErrorContrasena(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const mensaje = error.message.toLowerCase();
  return (
    mensaje.includes("mac could not be verified") ||
    mensaje.includes("invalid password") ||
    mensaje.includes("wrong password") ||
    mensaje.includes("mac verify failure")
  );
}

function abrirPkcs12(buffer: Buffer, contrasena: string): pkcs12.Pkcs12Pfx {
  let asn1: forge.asn1.Asn1;
  try {
    asn1 = forge.asn1.fromDer(forge.util.createBuffer(buffer.toString("binary")));
  } catch {
    throw new Error("El archivo PKCS#12 está corrupto o no tiene un formato válido");
  }

  try {
    return forge.pkcs12.pkcs12FromAsn1(asn1, false, contrasena);
  } catch (error) {
    if (esErrorContrasena(error)) throw new Error("La contraseña del certificado PKCS#12 es incorrecta");
    throw new Error("El archivo PKCS#12 está corrupto, usa un cifrado no soportado o no tiene un formato válido");
  }
}

function bagsDeTipo(pfx: pkcs12.Pkcs12Pfx, tipo: string): pkcs12.Bag[] {
  return pfx.getBags({ bagType: tipo })[tipo] ?? [];
}

function extraerLlavePrivada(pfx: pkcs12.Pkcs12Pfx): pki.rsa.PrivateKey {
  for (const tipo of [OID_PKCS8_SHROUDED_KEY_BAG, OID_KEY_BAG]) {
    for (const bag of bagsDeTipo(pfx, tipo)) {
      if (bag.key) return bag.key;
    }
  }
  throw new Error("El archivo PKCS#12 no contiene una clave privada legible");
}

function exportarLlavePrivadaPkcs8Pem(llave: pki.rsa.PrivateKey): string {
  const llaveAsn1 = forge.pki.privateKeyToAsn1(llave);
  const llavePkcs8 = forge.pki.wrapRsaPrivateKey(llaveAsn1);
  return normalizarPem(forge.pki.privateKeyInfoToPem(llavePkcs8));
}

function extraerCertificadosPem(pfx: pkcs12.Pkcs12Pfx): string[] {
  const certificados: string[] = [];
  for (const bag of bagsDeTipo(pfx, OID_CERT_BAG)) {
    if (!bag.cert) throw new Error("El archivo PKCS#12 contiene un certificado no legible o no soportado");
    certificados.push(normalizarPem(forge.pki.certificateToPem(bag.cert)));
  }
  if (certificados.length === 0) throw new Error("El archivo PKCS#12 no contiene el certificado del titular");
  return certificados;
}

function bufferDesdeExportacion(exportada: string | Buffer): Buffer {
  return Buffer.isBuffer(exportada) ? exportada : Buffer.from(exportada, "binary");
}

function spkiDesdeLlavePrivada(clavePrivadaPem: string): Buffer {
  const exportada = createPublicKey(clavePrivadaPem).export({ format: "der", type: "spki" });
  return bufferDesdeExportacion(exportada);
}

function spkiDesdeCertificado(certificadoPem: string): Buffer {
  const certificado = new X509Certificate(certificadoPem);
  const exportada = certificado.publicKey.export({ format: "der", type: "spki" });
  return bufferDesdeExportacion(exportada);
}

function separarTitularYCadena(
  clavePrivadaPem: string,
  certificadosPem: string[],
): { certificadoPem: string; cadenaCertificadosPem: string[] } {
  const publicaDesdeLlave = spkiDesdeLlavePrivada(clavePrivadaPem);
  let certificadoPem: string | undefined;
  const cadenaCertificadosPem: string[] = [];

  for (const certificadoCandidato of certificadosPem) {
    const publicaCertificado = spkiDesdeCertificado(certificadoCandidato);
    if (!certificadoPem && publicaDesdeLlave.equals(publicaCertificado)) certificadoPem = certificadoCandidato;
    else cadenaCertificadosPem.push(certificadoCandidato);
  }

  if (!certificadoPem) {
    throw new Error("La clave privada del certificado PKCS#12 no corresponde con la clave pública del certificado");
  }
  return { certificadoPem, cadenaCertificadosPem };
}

export async function leerCertificadoPkcs12(buffer: Buffer, contrasena: string): Promise<CertificadoPkcs12Leido> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0)
    throw new Error("El archivo PKCS#12 está vacío o no es un buffer válido");

  const pfx = abrirPkcs12(buffer, contrasena);
  const llavePrivada = extraerLlavePrivada(pfx);
  const clavePrivadaPem = exportarLlavePrivadaPkcs8Pem(llavePrivada);
  const certificadosPem = extraerCertificadosPem(pfx);
  const { certificadoPem, cadenaCertificadosPem } = separarTitularYCadena(clavePrivadaPem, certificadosPem);

  return {
    clavePrivadaPem,
    certificadoPem,
    cadenaCertificadosPem,
    metadatos: leerMetadatosCertificado(certificadoPem),
  };
}
