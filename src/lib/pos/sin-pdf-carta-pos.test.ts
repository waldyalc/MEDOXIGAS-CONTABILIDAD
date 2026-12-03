import { describe, expect, test } from "vitest";

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

function fuente(...partes: string[]): string {
  return readFileSync(join(process.cwd(), ...partes), "utf8");
}

const CONFIRMACION = fuente("src", "app", "(pos)", "pos", "_components", "vender", "confirmacion-venta.tsx");
const DETALLE = fuente("src", "app", "(pos)", "pos", "_components", "historial", "detalle-venta-pos.tsx");
const FACTURA_ERP = fuente("src", "app", "(main)", "dashboard", "facturacion", "[id]", "page.tsx");
const WRAPPER_ERP = fuente(
  "src",
  "app",
  "(main)",
  "dashboard",
  "facturacion",
  "[id]",
  "_components",
  "ticket-factura-erp.tsx",
);
const IMPRESION_POS = fuente("src", "lib", "pos", "impresion.ts");

const CADENA_POS_SIN_CARTA: Record<string, string> = {
  paginaPos: fuente("src", "app", "(pos)", "pos", "page.tsx"),
  paginaHistorialPos: fuente("src", "app", "(pos)", "pos", "historial", "page.tsx"),
  venderPos: fuente("src", "app", "(pos)", "pos", "_components", "vender", "vender-pos.tsx"),
  checkoutPos: fuente("src", "app", "(pos)", "pos", "_components", "vender", "checkout-pos.tsx"),
  confirmacionPos: CONFIRMACION,
  historialPos: fuente("src", "app", "(pos)", "pos", "_components", "historial", "historial-pos.tsx"),
  detallePos: DETALLE,
  estadoPantallasPos: fuente("src", "app", "api", "pos", "estado-pantallas", "route.ts"),
  cachePantallasPos: fuente("src", "lib", "pos", "cache-pantallas-pos.ts"),
  impresionPos: IMPRESION_POS,
};

describe("POS sin formato Carta/A4 visible ni API muerta", () => {
  test("el modal de venta y cotización POS solo expone el ticket térmico", () => {
    expect(CONFIRMACION).not.toContain("PDF Carta");
    expect(CONFIRMACION).not.toContain('"carta"');
    expect(CONFIRMACION).not.toContain('"carta-cotizacion"');

    expect(CONFIRMACION).toContain("Imprimir ticket");
    expect(CONFIRMACION).toContain("TicketPos");
    expect(CONFIRMACION).toContain("ImpresionPos");
  });

  test("el detalle del historial POS no genera ni descarga Carta/A4", () => {
    expect(DETALLE).not.toContain("Descargar PDF");
    expect(DETALLE).not.toContain("descargarPdf");

    expect(DETALLE).toContain("Imprimir ticket");
    expect(DETALLE).toContain("Ver en Contabilidad");
  });

  test("la carga, cache, API y componentes POS no arrastran plantillas ni armadores Carta/PDF", () => {
    for (const [nombre, codigo] of Object.entries(CADENA_POS_SIN_CARTA)) {
      expect(codigo, `${nombre} todavía arrastra plantillaFactura/plantillaCotizacion`).not.toMatch(
        /plantillaFactura|plantillaCotizacion/,
      );
      expect(codigo, `${nombre} todavía referencia Carta/PDF POS`).not.toMatch(
        /CartaFacturaPOS|CartaCotizacionPOS|armarCartaFactura|armarCartaCotizacion|facturaVentaAPdf|DocumentoCartaFacturaPOS|DocumentoCartaCotizacionPOS/,
      );
    }
  });

  test("los módulos muertos de Carta/PDF POS no existen y el armador solo conserva tickets", () => {
    expect(existsSync(join(process.cwd(), "src", "components", "pos", "documento-carta-pos.tsx"))).toBe(false);
    expect(existsSync(join(process.cwd(), "src", "lib", "pos", "factura-pdf.tsx"))).toBe(false);
    expect(IMPRESION_POS).not.toContain("OpcionesCartaPOS");
    expect(IMPRESION_POS).toContain("armarTicketFactura");
    expect(IMPRESION_POS).toContain("armarTicketCotizacion");
  });
});

describe("formato Carta/A4 y ticket en Facturación ERP", () => {
  test("el detalle ERP conserva DocumentoPapel y cruza el ticket por un wrapper client", () => {
    expect(FACTURA_ERP).toContain("DocumentoPapel");
    expect(FACTURA_ERP).toContain("armarTicketFacturaVista");
    expect(FACTURA_ERP).toContain("<VistaDocumentoVenta");
    expect(FACTURA_ERP).toContain("<TicketFacturaErp payload={ticket} />");
    expect(FACTURA_ERP).not.toContain('from "@/components/pos/ticket-pos"');
    expect(FACTURA_ERP).not.toContain("<TicketPos");

    expect(WRAPPER_ERP.trimStart().startsWith('"use client";')).toBe(true);
    expect(WRAPPER_ERP).toContain('import { TicketPos } from "@/components/pos/ticket-pos";');
    expect(WRAPPER_ERP).toContain("<TicketPos payload={payload} />");
  });
});
