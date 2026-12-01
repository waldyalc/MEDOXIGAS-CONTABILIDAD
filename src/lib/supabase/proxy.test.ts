import { describe, expect, it } from "vitest";

import { canonizarRutaReceptorEcf } from "./proxy";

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
