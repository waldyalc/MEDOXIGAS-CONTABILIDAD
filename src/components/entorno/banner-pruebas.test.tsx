import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { BannerPruebas, esEntornoPruebas } from "./banner-pruebas";

let valorPrevioEntorno: string | undefined;

beforeEach(() => {
  valorPrevioEntorno = process.env.NEXT_PUBLIC_ENTORNO;
  delete process.env.NEXT_PUBLIC_ENTORNO;
});

afterEach(() => {
  if (valorPrevioEntorno === undefined) delete process.env.NEXT_PUBLIC_ENTORNO;
  else process.env.NEXT_PUBLIC_ENTORNO = valorPrevioEntorno;
});

describe("esEntornoPruebas", () => {
  it("devuelve false cuando el valor es undefined, vacío o produccion", () => {
    expect(esEntornoPruebas()).toBe(false);
    expect(esEntornoPruebas(undefined)).toBe(false);
    expect(esEntornoPruebas("")).toBe(false);
    expect(esEntornoPruebas("produccion")).toBe(false);
  });

  it("solo reconoce pruebas ignorando espacios y mayúsculas", () => {
    expect(esEntornoPruebas("pruebas")).toBe(true);
    expect(esEntornoPruebas("  PRUEBAS  ")).toBe(true);
    expect(esEntornoPruebas("prueba")).toBe(false);
  });

  it("lee NEXT_PUBLIC_ENTORNO solo cuando no recibe un valor explícito", () => {
    process.env.NEXT_PUBLIC_ENTORNO = "pruebas";

    expect(esEntornoPruebas()).toBe(true);
    expect(esEntornoPruebas("produccion")).toBe(false);
  });
});

describe("BannerPruebas", () => {
  it("no renderiza nada cuando el valor es undefined, vacío o produccion", () => {
    expect(renderToStaticMarkup(<BannerPruebas />)).toBe("");
    expect(renderToStaticMarkup(<BannerPruebas entorno={undefined} />)).toBe("");
    expect(renderToStaticMarkup(<BannerPruebas entorno="" />)).toBe("");
    expect(renderToStaticMarkup(<BannerPruebas entorno="produccion" />)).toBe("");
  });

  it("renderiza la franja discreta con el texto completo en entorno de pruebas", () => {
    const html = renderToStaticMarkup(<BannerPruebas entorno="pruebas" />);

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-label="Entorno de pruebas"');
    expect(html).toContain("ENTORNO DE PRUEBAS · Base de datos OXYMAT-PRUEBAS (no afecta producción)");
    expect(html).toContain("print:hidden");
    expect(html).toContain("bg-amber-500/15");
    expect(html).toContain("dark:text-amber-200");
    expect(html).toContain('width="14"');
    expect(html).toContain('height="14"');
  });

  it("renderiza el texto compacto cuando compacto es true", () => {
    const html = renderToStaticMarkup(<BannerPruebas entorno="pruebas" compacto />);

    expect(html).toContain("ENTORNO DE PRUEBAS · OXYMAT-PRUEBAS (no afecta producción)");
    expect(html).not.toContain("Base de datos OXYMAT-PRUEBAS");
  });
});
