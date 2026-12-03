import { describe, expect, it } from "vitest";

import { CERTIFICADO_QZ_PEM } from "./qz-certificado";
import {
  describirCertificadoQz,
  firmaQzDisponible,
  firmarMensajeQz,
  NOMBRE_VARIABLE_CLAVE_QZ,
  obtenerClavePrivadaQz,
  verificarFirmaQz,
} from "./qz-firma";
import crypto from "node:crypto";

function generarParLlavesPrueba(): { privadaPem: string; publicaPem: string } {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  return {
    privadaPem: privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
    publicaPem: publicKey.export({ format: "pem", type: "spki" }).toString(),
  };
}

function aBase64(pem: string): string {
  return Buffer.from(pem, "utf8").toString("base64");
}

describe("firma QZ server-side", () => {
  it("decodifica la llave privada desde base64 de una sola línea", () => {
    const { privadaPem } = generarParLlavesPrueba();
    const decodificada = obtenerClavePrivadaQz(aBase64(privadaPem));
    expect(decodificada).toBe(privadaPem);
  });

  it("devuelve null cuando la variable falta, está vacía o no es una llave privada", () => {
    expect(obtenerClavePrivadaQz(undefined)).toBeNull();
    expect(obtenerClavePrivadaQz("")).toBeNull();
    expect(obtenerClavePrivadaQz("   ")).toBeNull();
    expect(obtenerClavePrivadaQz(aBase64("texto que no es pem"))).toBeNull();
    expect(firmaQzDisponible(undefined)).toBe(false);
    expect(firmaQzDisponible(aBase64("cualquier cosa"))).toBe(false);
  });

  it("la variable de entorno documentada es QZ_PRIVATE_KEY_B64", () => {
    expect(NOMBRE_VARIABLE_CLAVE_QZ).toBe("QZ_PRIVATE_KEY_B64");
  });

  it("firma con RSA-SHA512 en base64 y la firma verifica contra la llave pública", () => {
    const { privadaPem, publicaPem } = generarParLlavesPrueba();
    const solicitud = '{"call":"printers.getDefault","timestamp":1780000000000}';

    const firma = firmarMensajeQz(solicitud, privadaPem);

    expect(typeof firma).toBe("string");
    expect(firma.length).toBeGreaterThan(100);
    expect(() => Buffer.from(firma, "base64")).not.toThrow();
    const verificada = crypto.verify(
      "sha512",
      Buffer.from(solicitud, "utf8"),
      publicaPem,
      Buffer.from(firma, "base64"),
    );
    expect(verificada).toBe(true);
  });

  it("la firma es byte a byte sensible: cualquier cambio en el texto la invalida", () => {
    const { privadaPem, publicaPem } = generarParLlavesPrueba();
    const firma = firmarMensajeQz("mensaje original", privadaPem);
    const verificada = crypto.verify(
      "sha512",
      Buffer.from("mensaje alterado", "utf8"),
      publicaPem,
      Buffer.from(firma, "base64"),
    );
    expect(verificada).toBe(false);
  });

  it("verificarFirmaQz valida contra el certificado PEM y no lanza con entradas corruptas", () => {
    const { privadaPem, publicaPem } = generarParLlavesPrueba();
    const solicitud = "texto de prueba";
    const firma = firmarMensajeQz(solicitud, privadaPem);
    const certificadoFalso = `-----BEGIN CERTIFICATE-----\n${Buffer.from(publicaPem).toString("base64")}\n-----END CERTIFICATE-----`;

    expect(verificarFirmaQz({ solicitud, firmaBase64: firma, certificadoPem: certificadoFalso })).toBe(false);
    expect(verificarFirmaQz({ solicitud, firmaBase64: "no-base64!!!", certificadoPem: CERTIFICADO_QZ_PEM })).toBe(
      false,
    );
    expect(verificarFirmaQz({ solicitud, firmaBase64: firma, certificadoPem: "no es un certificado" })).toBe(false);
  });
});

describe("certificado digital OXYMAT para QZ", () => {
  it("es un X509 parseable con sujeto OXYMAT y llave RSA de al menos 2048 bits", () => {
    const resumen = describirCertificadoQz(CERTIFICADO_QZ_PEM);
    expect(resumen.sujeto).toContain("OXYMAT");
    expect(resumen.sujeto).toContain("CN");
    expect(resumen.bitsLlave).toBeGreaterThanOrEqual(2048);
  });

  it("sigue vigente y no expira antes de 2035 (renovar antes de nov-2036)", () => {
    const resumen = describirCertificadoQz(CERTIFICADO_QZ_PEM);
    expect(resumen.validoHasta.getTime()).toBeGreaterThan(Date.now());
    expect(resumen.validoHasta.getFullYear()).toBeGreaterThanOrEqual(2035);
  });

  it("es autofirmado: emisor y sujeto coinciden (requisito del modelo override.crt)", () => {
    const x509 = new crypto.X509Certificate(CERTIFICADO_QZ_PEM);
    expect(x509.issuer.replaceAll("\n", "")).toBe(x509.subject.replaceAll("\n", ""));
  });
});
