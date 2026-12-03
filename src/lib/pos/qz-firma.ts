/**
 * Firma digital server-side de mensajes QZ Tray.
 *
 * QZ Tray suprime sus diálogos de seguridad únicamente cuando cada petición
 * privilegiada llega firmada con una llave privada cuyo certificado es
 * confiable para la caja (ver `docs/investigaciones/qz-tray-pos.md`). Este
 * módulo es exclusivo del servidor: la llave privada jamás debe llegar al
 * navegador. El cliente solo conoce los endpoints `/api/qz/certificado` y
 * `/api/qz/firmar`.
 *
 * Formato verificado contra `qz-tray@2.3.0` y la documentación oficial:
 * RSA 2048 bits, algoritmo SHA512 con padding PKCS#1 v1.5 (el default de
 * `crypto.sign` para llaves RSA), salida base64 en texto plano.
 */
import crypto from "node:crypto";

export const NOMBRE_VARIABLE_CLAVE_QZ = "QZ_PRIVATE_KEY_B64";

/**
 * Decodifica la llave privada PEM guardada en base64 de una sola línea.
 *
 * Las variables de entorno multilínea se rompen con facilidad en systemd,
 * Vercel y archivos `.env`; por eso la llave se guarda codificada en base64
 * estándar sin saltos de línea. Devuelve `null` si falta o está corrupta,
 * nunca lanza: la impresión debe degradar a modo anónimo, no romperse.
 */
export function obtenerClavePrivadaQz(
  valor: string | undefined = process.env[NOMBRE_VARIABLE_CLAVE_QZ],
): string | null {
  const limpio = valor?.trim();
  if (!limpio) return null;

  try {
    const pem = Buffer.from(limpio, "base64").toString("utf8");
    if (!pem.includes("-----BEGIN PRIVATE KEY-----") || !pem.includes("-----END PRIVATE KEY-----")) return null;
    return pem;
  } catch {
    return null;
  }
}

/** Indica si este servidor tiene la llave configurada para firmar peticiones QZ. */
export function firmaQzDisponible(valor?: string): boolean {
  return obtenerClavePrivadaQz(valor) !== null;
}

/**
 * Firma el texto exacto que entrega el cliente de QZ (`toSign`).
 *
 * El texto incluye el timestamp y el payload de la llamada; debe firmarse
 * byte a byte en UTF-8 sin normalizar ni alterar. Lanza si la llave es
 * inválida: el caller (route handler) convierte eso en 500 tipificado.
 */
export function firmarMensajeQz(solicitud: string, clavePrivadaPem: string): string {
  return crypto.sign("sha512", Buffer.from(solicitud, "utf8"), clavePrivadaPem).toString("base64");
}

/** Verifica una firma contra el certificado público; usado por candados y scripts operativos. */
export function verificarFirmaQz(input: { solicitud: string; firmaBase64: string; certificadoPem: string }): boolean {
  try {
    return crypto.verify(
      "sha512",
      Buffer.from(input.solicitud, "utf8"),
      input.certificadoPem,
      Buffer.from(input.firmaBase64, "base64"),
    );
  } catch {
    return false;
  }
}

export interface ResumenCertificadoQz {
  sujeto: string;
  validoHasta: Date;
  bitsLlave: number | undefined;
}

/** Lee metadatos del certificado público para candados (expiración, tamaño de llave, CN presente). */
export function describirCertificadoQz(certificadoPem: string): ResumenCertificadoQz {
  const x509 = new crypto.X509Certificate(certificadoPem);
  const detalles = x509.publicKey.asymmetricKeyDetails;
  return {
    sujeto: x509.subject.replaceAll("\n", ", "),
    validoHasta: new Date(x509.validTo),
    bitsLlave: detalles?.modulusLength,
  };
}
