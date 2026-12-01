import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  consultarResultadoDgii,
  enviarAprobacionComercialDgii,
  enviarEcfDgii,
  type FetchEcf,
  obtenerTokenDgii,
} from "./cliente-dgii";
import {
  asegurarEmisionEcfHabilitada,
  ENV_ECF_EMISION_HABILITADA,
  estaEmisionEcfHabilitada,
  MENSAJE_ECF_EMISION_DESHABILITADA,
} from "./estado-modulo";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getRol: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/rol", () => ({ getRol: mocks.getRol }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import { consultarEstadoFacturaEcfAction, emitirFacturaEcfAction } from "@/lib/facturacion/emision-ecf-acciones";

let valorPrevioEmisionHabilitada: string | undefined;

beforeEach(() => {
  valorPrevioEmisionHabilitada = process.env[ENV_ECF_EMISION_HABILITADA];
  delete process.env[ENV_ECF_EMISION_HABILITADA];
  vi.clearAllMocks();
});

afterEach(() => {
  if (valorPrevioEmisionHabilitada === undefined) delete process.env[ENV_ECF_EMISION_HABILITADA];
  else process.env[ENV_ECF_EMISION_HABILITADA] = valorPrevioEmisionHabilitada;
});

describe("estado del candado de emisión e-CF", () => {
  it("es fail-closed y solo acepta el valor exacto ACTIVA tras recortar espacios", () => {
    expect(estaEmisionEcfHabilitada({})).toBe(false);
    expect(estaEmisionEcfHabilitada({ [ENV_ECF_EMISION_HABILITADA]: "true" })).toBe(false);
    expect(estaEmisionEcfHabilitada({ [ENV_ECF_EMISION_HABILITADA]: "1" })).toBe(false);
    expect(estaEmisionEcfHabilitada({ [ENV_ECF_EMISION_HABILITADA]: "activa" })).toBe(false);
    expect(estaEmisionEcfHabilitada({ [ENV_ECF_EMISION_HABILITADA]: "ACTIVA" })).toBe(true);
    expect(estaEmisionEcfHabilitada({ [ENV_ECF_EMISION_HABILITADA]: " ACTIVA " })).toBe(true);
  });

  it("asegurarEmisionEcfHabilitada lanza el mensaje operativo solo cuando falta ACTIVA", () => {
    expect(() => asegurarEmisionEcfHabilitada({})).toThrow(MENSAJE_ECF_EMISION_DESHABILITADA);
    expect(() => asegurarEmisionEcfHabilitada({ [ENV_ECF_EMISION_HABILITADA]: "activa" })).toThrow(
      MENSAJE_ECF_EMISION_DESHABILITADA,
    );
    expect(() => asegurarEmisionEcfHabilitada({ [ENV_ECF_EMISION_HABILITADA]: "ACTIVA" })).not.toThrow();
  });
});

describe("cuello de botella HTTP DGII", () => {
  it("bloquea las 4 salidas en testecf, certecf y ecf aunque confirmen producción", async () => {
    for (const ambiente of ["testecf", "certecf", "ecf"] as const) {
      const contador = { llamadas: 0 };
      const fetchFn: FetchEcf = async () => {
        contador.llamadas += 1;
        return new Response("{}", { status: 200 });
      };

      await expect(
        obtenerTokenDgii({
          ambiente,
          clavePrivadaPem: "clave",
          certificadoPem: "certificado",
          fetchFn,
          confirmarProduccion: true,
        }),
      ).rejects.toThrow(MENSAJE_ECF_EMISION_DESHABILITADA);
      await expect(
        enviarEcfDgii({
          ambiente,
          token: "token",
          nombreArchivo: "documento.xml",
          xmlFirmado: "<ECF />",
          esRfce: false,
          fetchFn,
          confirmarProduccion: true,
        }),
      ).rejects.toThrow(MENSAJE_ECF_EMISION_DESHABILITADA);
      await expect(
        enviarAprobacionComercialDgii({
          ambiente,
          token: "token",
          nombreArchivo: "acecf.xml",
          xmlFirmado: "<ACECF />",
          fetchFn,
          confirmarProduccion: true,
        }),
      ).rejects.toThrow(MENSAJE_ECF_EMISION_DESHABILITADA);
      await expect(
        consultarResultadoDgii({
          ambiente,
          token: "token",
          trackId: "track-id",
          fetchFn,
          confirmarProduccion: true,
        }),
      ).rejects.toThrow(MENSAJE_ECF_EMISION_DESHABILITADA);
      expect(contador.llamadas).toBe(0);
    }
  });
});

describe("server actions de emisión e-CF", () => {
  it("devuelven el bloqueo antes de rol, Supabase o red", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    try {
      const facturaId = "123e4567-e89b-42d3-a456-426614174000";

      await expect(emitirFacturaEcfAction(facturaId)).resolves.toEqual({
        ok: false,
        error: MENSAJE_ECF_EMISION_DESHABILITADA,
      });
      await expect(consultarEstadoFacturaEcfAction(facturaId)).resolves.toEqual({
        ok: false,
        error: MENSAJE_ECF_EMISION_DESHABILITADA,
      });

      expect(mocks.getRol).not.toHaveBeenCalled();
      expect(mocks.createClient).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("candado estático de emisión e-CF", () => {
  it("mantiene el cuello de botella, las actions y el guardia del formulario conectados", () => {
    const cliente = readFileSync(join(process.cwd(), "src/lib/ecf/cliente-dgii.ts"), "utf8");
    const acciones = readFileSync(join(process.cwd(), "src/lib/facturacion/emision-ecf-acciones.ts"), "utf8");
    const formulario = readFileSync(
      join(process.cwd(), "src/components/documento-venta/documento-venta-form.tsx"),
      "utf8",
    );

    expect(cliente).toContain('import { asegurarEmisionEcfHabilitada } from "./estado-modulo";');
    expect(cliente).toContain("asegurarEmisionEcfHabilitada();");
    expect(acciones).toContain("estaEmisionEcfHabilitada");
    expect(acciones).toContain("MENSAJE_ECF_EMISION_DESHABILITADA");
    expect(acciones).toContain("if (!estaEmisionEcfHabilitada())");

    expect(formulario).toContain("emisionEcfHabilitada?: boolean");
    expect(formulario).toContain("emisionEcfHabilitada = false");
    expect(formulario).toContain("if (facturaElectronica && emisionEcfHabilitada)");
    expect(formulario).toContain("pendiente && facturaElectronica && emisionEcfHabilitada");
    const indiceGuardia = formulario.indexOf("if (facturaElectronica && emisionEcfHabilitada)");
    const indiceEmision = formulario.indexOf("emitirFacturaEcfAction(resultado.id)");
    expect(indiceGuardia).toBeGreaterThanOrEqual(0);
    expect(indiceEmision).toBeGreaterThan(indiceGuardia);
  });

  it("mantiene el candado 403 en certificado y en los tres runners salientes de pruebas", () => {
    const certificado = readFileSync(join(process.cwd(), "src/app/api/ecf/config/certificado/route.ts"), "utf8");
    const excel = readFileSync(join(process.cwd(), "src/app/api/ecf/pruebas/ejecutar-excel/route.ts"), "utf8");
    const acecf = readFileSync(join(process.cwd(), "src/app/api/ecf/pruebas/ejecutar-acecf/route.ts"), "utf8");
    const simulacion = readFileSync(
      join(process.cwd(), "src/app/api/ecf/pruebas/ejecutar-simulacion/route.ts"),
      "utf8",
    );

    for (const contenido of [certificado, excel, acecf, simulacion]) {
      expect(contenido).toContain("estaEmisionEcfHabilitada");
      expect(contenido).toContain("MENSAJE_ECF_EMISION_DESHABILITADA");
      expect(contenido).toContain("jsonError(MENSAJE_ECF_EMISION_DESHABILITADA, 403)");
    }
    expect(certificado).toContain("activo && !estaEmisionEcfHabilitada()");
    expect(excel).toContain('modo === "enviar_testecf" && !estaEmisionEcfHabilitada()');
    expect(acecf).toContain('entrada.modo === "enviar_dgii" && !estaEmisionEcfHabilitada()');
    expect(simulacion).toContain('entrada.modo === "enviar_dgii" && !estaEmisionEcfHabilitada()');
  });
});
