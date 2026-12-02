import { describe, expect, test } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

const RUTA_PAGINA_FACTURACION = join(process.cwd(), "src", "app", "(main)", "dashboard", "facturacion", "page.tsx");
const RUTA_TARJETAS_EMISION = join(
  process.cwd(),
  "src",
  "app",
  "(main)",
  "dashboard",
  "facturacion",
  "_components",
  "tarjetas-emision.tsx",
);
const RUTA_FACTURAS_TABLA = join(
  process.cwd(),
  "src",
  "app",
  "(main)",
  "dashboard",
  "facturacion",
  "_components",
  "facturas-tabla.tsx",
);

const pagina = readFileSync(RUTA_PAGINA_FACTURACION, "utf8");
const tarjetas = readFileSync(RUTA_TARJETAS_EMISION, "utf8");
const tabla = readFileSync(RUTA_FACTURAS_TABLA, "utf8");

function indiceEn(fuente: string, busqueda: string, mensaje: string): number {
  const indice = fuente.indexOf(busqueda);
  expect(indice, mensaje).toBeGreaterThanOrEqual(0);
  return indice;
}

function indiceDesde(fuente: string, busqueda: string, desde: number, mensaje: string): number {
  const indice = fuente.indexOf(busqueda, desde);
  expect(indice, mensaje).toBeGreaterThanOrEqual(desde);
  return indice;
}

describe("resumen superior de emisión electrónica en Facturación", () => {
  test("la página importa y evalúa el candado de emisión e-CF", () => {
    expect(pagina, "La página debe importar el candado central en vez de leer process.env por su cuenta").toContain(
      'import { estaEmisionEcfHabilitada } from "@/lib/ecf/estado-modulo";',
    );
    expect(pagina, "La página debe evaluar el candado antes de renderizar el resumen").toContain(
      "const emisionEcfHabilitada = estaEmisionEcfHabilitada();",
    );
  });

  test("el Suspense, el skeleton y las tarjetas quedan dentro de la condición del candado", () => {
    const inicioCondicional = indiceEn(
      pagina,
      "{emisionEcfHabilitada ? (",
      "El resumen debe renderizarse solo cuando el candado esté habilitado",
    );
    const inicioSuspense = indiceDesde(
      pagina,
      "<Suspense",
      inicioCondicional,
      "El Suspense del resumen debe quedar dentro de la condición",
    );
    const inicioFallback = indiceDesde(
      pagina,
      "fallback={",
      inicioSuspense,
      "El skeleton de las tarjetas debe quedar dentro del Suspense condicionado",
    );
    const inicioTarjetas = indiceDesde(
      pagina,
      "<TarjetasEmisionContadas",
      inicioFallback,
      "TarjetasEmisionContadas debe quedar dentro del Suspense condicionado",
    );
    const cierreCondicional = indiceDesde(
      pagina,
      ") : null}",
      inicioTarjetas,
      "La condición debe cerrar después de las tarjetas para no pintar skeleton cuando el candado está apagado",
    );

    expect(inicioSuspense).toBeGreaterThan(inicioCondicional);
    expect(inicioFallback).toBeGreaterThan(inicioSuspense);
    expect(inicioTarjetas).toBeGreaterThan(inicioFallback);
    expect(cierreCondicional).toBeGreaterThan(inicioTarjetas);
  });

  test("el conteo del resumen solo se ejecuta dentro de TarjetasEmisionContadas", () => {
    const inicioComponente = indiceEn(
      pagina,
      "async function TarjetasEmisionContadas",
      "TarjetasEmisionContadas debe seguir existiendo para reaparecer cuando e-CF se habilite",
    );
    const llamadaResumen = indiceDesde(
      pagina,
      "await getResumenEmisionFacturas()",
      inicioComponente,
      "El conteo debe seguir encapsulado en TarjetasEmisionContadas",
    );
    const renderTarjetas = indiceDesde(
      pagina,
      "<TarjetasEmision",
      llamadaResumen,
      "El conteo debe alimentar TarjetasEmision",
    );

    expect(llamadaResumen).toBeLessThan(renderTarjetas);
    expect(pagina.match(/getResumenEmisionFacturas\(\)/g)).toHaveLength(1);
  });

  test("no elimina TarjetasEmision ni la columna Estado de emisión de la tabla", () => {
    expect(tarjetas, "Las tarjetas deben seguir implementadas para el modo habilitado").toContain(
      "export function TarjetasEmision",
    );
    expect(tarjetas).toContain('aria-label="Resumen de emisión electrónica"');
    expect(tarjetas).toContain('etiqueta="Sin emisión"');
    expect(tarjetas).toContain('etiqueta="En proceso"');

    expect(tabla, "La columna de estado de emisión queda fuera de este cambio y no debe eliminarse").toContain(
      'encabezado: "Estado de emisión"',
    );
    expect(tabla).toContain("<EstadoEmisionCelda factura={factura} />");
    expect(tabla).toContain("derivarEstadoEmisionFactura");
  });
});
