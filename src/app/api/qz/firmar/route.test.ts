import { NextRequest } from "next/server";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NOMBRE_VARIABLE_CLAVE_QZ } from "@/lib/pos/qz-firma";

import crypto from "node:crypto";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: { getUser: mocks.getUser } })),
}));

const { POST } = await import("./route");

function generarParLlavesPrueba(): { privadaPem: string; publicaPem: string } {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  return {
    privadaPem: privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
    publicaPem: publicKey.export({ format: "pem", type: "spki" }).toString(),
  };
}

function configurarLlave(privadaPem: string): void {
  process.env[NOMBRE_VARIABLE_CLAVE_QZ] = Buffer.from(privadaPem, "utf8").toString("base64");
}

function peticion(cuerpo: unknown): NextRequest {
  return new NextRequest("http://localhost/api/qz/firmar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
  });
}

function autenticarUsuario() {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "usuario-prueba" } }, error: null });
}

function rechazarUsuario() {
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
}

describe("POST /api/qz/firmar", () => {
  let valorPrevio: string | undefined;
  let llaves: ReturnType<typeof generarParLlavesPrueba>;

  beforeEach(() => {
    valorPrevio = process.env[NOMBRE_VARIABLE_CLAVE_QZ];
    llaves = generarParLlavesPrueba();
    autenticarUsuario();
  });

  afterEach(() => {
    if (valorPrevio === undefined) delete process.env[NOMBRE_VARIABLE_CLAVE_QZ];
    else process.env[NOMBRE_VARIABLE_CLAVE_QZ] = valorPrevio;
    vi.clearAllMocks();
  });

  it("devuelve 503 cuando la llave privada no está configurada", async () => {
    delete process.env[NOMBRE_VARIABLE_CLAVE_QZ];

    const respuesta = await POST(peticion({ solicitud: "texto" }));

    expect(respuesta.status).toBe(503);
  });

  it("devuelve 400 con JSON inválido, sin solicitud, vacía o demasiado larga", async () => {
    configurarLlave(llaves.privadaPem);

    expect((await POST(peticion("{ esto no es json"))).status).toBe(400);
    expect((await POST(peticion({ otro: "campo" }))).status).toBe(400);
    expect((await POST(peticion({ solicitud: "   " }))).status).toBe(400);
    expect((await POST(peticion({ solicitud: 42 }))).status).toBe(400);
    expect((await POST(peticion({ solicitud: "x".repeat(10_001) }))).status).toBe(400);
  });

  it("devuelve 401 cuando no hay sesión de usuario y no firma", async () => {
    configurarLlave(llaves.privadaPem);
    rechazarUsuario();

    const respuesta = await POST(peticion({ solicitud: "texto a firmar" }));

    expect(respuesta.status).toBe(401);
    const cuerpo = (await respuesta.json()) as { ok: boolean };
    expect(cuerpo.ok).toBe(false);
  });

  it("firma con RSA-SHA512 verificable contra la llave pública cuando hay sesión", async () => {
    configurarLlave(llaves.privadaPem);
    const solicitud = '{"call":"printers.getDefault","timestamp":1780000000000}';

    const respuesta = await POST(peticion({ solicitud }));

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("Content-Type")).toContain("text/plain");
    expect(respuesta.headers.get("Cache-Control")).toBe("no-store");
    const firmaBase64 = await respuesta.text();
    const verificada = crypto.verify(
      "sha512",
      Buffer.from(solicitud, "utf8"),
      llaves.publicaPem,
      Buffer.from(firmaBase64, "base64"),
    );
    expect(verificada).toBe(true);
  });

  it("no expone la llave privada en ninguna respuesta", async () => {
    configurarLlave(llaves.privadaPem);
    const respuesta = await POST(peticion({ solicitud: "texto" }));
    const firma = await respuesta.text();

    expect(firma).not.toContain("PRIVATE KEY");
    expect(firma).not.toContain(llaves.privadaPem.slice(40, 100));
  });
});
