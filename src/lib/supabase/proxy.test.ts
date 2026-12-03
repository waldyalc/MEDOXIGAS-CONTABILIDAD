import { NextRequest } from "next/server";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { canonizarRutaReceptorEcf, updateSession } from "./proxy";

describe("canonizarRutaReceptorEcf", () => {
  it("deja intactas las rutas canónicas en minúsculas", () => {
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/fe/autenticacion/api/semilla")).toBe(
      "/api/ecf/131488791/fe/autenticacion/api/semilla",
    );
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/fe/autenticacion/api/validacioncertificado")).toBe(
      "/api/ecf/131488791/fe/autenticacion/api/validacioncertificado",
    );
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/fe/recepcion/api/ecf")).toBe(
      "/api/ecf/131488791/fe/recepcion/api/ecf",
    );
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/fe/aprobacioncomercial/api/ecf")).toBe(
      "/api/ecf/131488791/fe/aprobacioncomercial/api/ecf",
    );
  });

  it("canoniza la capitalización que usa la DGII en sus propios servicios", () => {
    // Candado del error de certificación 01-12-2026: el arnés de la DGII
    // llamó con mayúsculas (sus servicios usan /fe/Autenticacion/api/ValidacionCertificado)
    // y el proxy redirigía a /login -> HTTP BadRequest en el portal.
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/fe/Autenticacion/api/ValidacionCertificado")).toBe(
      "/api/ecf/131488791/fe/autenticacion/api/validacioncertificado",
    );
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/fe/Autenticacion/api/Semilla")).toBe(
      "/api/ecf/131488791/fe/autenticacion/api/semilla",
    );
  });

  it("canoniza capitalizaciones arbitrarias en todos los endpoints", () => {
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/FE/RECEPCION/API/ECF")).toBe(
      "/api/ecf/131488791/fe/recepcion/api/ecf",
    );
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/Fe/AprobacionComercial/Api/Ecf")).toBe(
      "/api/ecf/131488791/fe/aprobacioncomercial/api/ecf",
    );
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/fe/autenticacion/api/validacionCertificado")).toBe(
      "/api/ecf/131488791/fe/autenticacion/api/validacioncertificado",
    );
  });

  it("acepta RNC de 11 dígitos y tolera barra final", () => {
    expect(canonizarRutaReceptorEcf("/api/ecf/13148879101/fe/recepcion/api/ecf")).toBe(
      "/api/ecf/13148879101/fe/recepcion/api/ecf",
    );
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/fe/autenticacion/api/semilla/")).toBe(
      "/api/ecf/131488791/fe/autenticacion/api/semilla",
    );
  });

  it("rechaza rutas que no son del receptor e-CF", () => {
    expect(canonizarRutaReceptorEcf("/api/ecf/13148879/fe/autenticacion/api/semilla")).toBeNull();
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/fe/otra/cosa")).toBeNull();
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791/fe/autenticacion/api/semilla/extra")).toBeNull();
    expect(canonizarRutaReceptorEcf("/login")).toBeNull();
    expect(canonizarRutaReceptorEcf("/dashboard")).toBeNull();
    expect(canonizarRutaReceptorEcf("/api/ecf/131488791")).toBeNull();
  });
});

describe("updateSession — compuertas públicas del carril QZ", () => {
  let urlPrevia: string | undefined;
  let keyPrevia: string | undefined;

  beforeEach(() => {
    urlPrevia = process.env.NEXT_PUBLIC_SUPABASE_URL;
    keyPrevia = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  });

  afterEach(() => {
    if (urlPrevia === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = urlPrevia;
    if (keyPrevia === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = keyPrevia;
  });

  it("deja pasar /api/qz/certificado sin sesión: el certificado es público por diseño de QZ", async () => {
    const respuesta = await updateSession(new NextRequest("http://localhost/api/qz/certificado"));
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get("location")).toBeNull();
  });

  it("deja pasar los artefactos públicos de provisioning /qz-caja/ sin sesión", async () => {
    const crt = await updateSession(new NextRequest("http://localhost/qz-caja/override.crt"));
    expect(crt.status).toBe(200);
    const bat = await updateSession(new NextRequest("http://localhost/qz-caja/instalar-certificado-qz.bat"));
    expect(bat.status).toBe(200);
  });

  it("sigue redirigiendo /api/qz/firmar al login sin sesión: firmar jamás es público", async () => {
    const respuesta = await updateSession(new NextRequest("http://localhost/api/qz/firmar", { method: "POST" }));
    expect(respuesta.status).toBe(307);
    expect(respuesta.headers.get("location")).toContain("/login");
  });
});
