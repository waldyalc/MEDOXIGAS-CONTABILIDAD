import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CERTIFICADO_QZ_PEM } from "@/lib/pos/qz-certificado";
import { NOMBRE_VARIABLE_CLAVE_QZ } from "@/lib/pos/qz-firma";

import { GET } from "./route";

describe("GET /api/qz/certificado", () => {
  let valorPrevio: string | undefined;

  beforeEach(() => {
    valorPrevio = process.env[NOMBRE_VARIABLE_CLAVE_QZ];
  });

  afterEach(() => {
    if (valorPrevio === undefined) delete process.env[NOMBRE_VARIABLE_CLAVE_QZ];
    else process.env[NOMBRE_VARIABLE_CLAVE_QZ] = valorPrevio;
  });

  it("devuelve 404 cuando la llave privada no está configurada (cae a modo anónimo)", async () => {
    delete process.env[NOMBRE_VARIABLE_CLAVE_QZ];

    const respuesta = GET();

    expect(respuesta.status).toBe(404);
    const cuerpo = (await respuesta.json()) as { ok: boolean; error: string };
    expect(cuerpo.ok).toBe(false);
    expect(cuerpo.error).toContain("no está configurada");
  });

  it("devuelve 404 también si la llave configurada está corrupta", () => {
    process.env[NOMBRE_VARIABLE_CLAVE_QZ] = Buffer.from("no es una llave", "utf8").toString("base64");

    const respuesta = GET();

    expect(respuesta.status).toBe(404);
  });

  it("sirve el certificado público en texto plano cuando la firma está configurada", async () => {
    const pemFalso = "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n";
    process.env[NOMBRE_VARIABLE_CLAVE_QZ] = Buffer.from(pemFalso, "utf8").toString("base64");

    const respuesta = GET();

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("Content-Type")).toContain("text/plain");
    expect(respuesta.headers.get("Cache-Control")).toBe("no-store");
    const texto = await respuesta.text();
    expect(texto).toContain("-----BEGIN CERTIFICATE-----");
    expect(texto.trim()).toBe(CERTIFICADO_QZ_PEM.trim());
  });
});
