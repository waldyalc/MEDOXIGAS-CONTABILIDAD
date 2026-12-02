import { describe, expect, test } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

const CONFIRMACION = readFileSync(
  join(process.cwd(), "src", "app", "(pos)", "pos", "_components", "vender", "confirmacion-venta.tsx"),
  "utf8",
);
const DETALLE = readFileSync(
  join(process.cwd(), "src", "app", "(pos)", "pos", "_components", "historial", "detalle-venta-pos.tsx"),
  "utf8",
);
const FACTURA_ERP = readFileSync(
  join(process.cwd(), "src", "app", "(main)", "dashboard", "facturacion", "[id]", "page.tsx"),
  "utf8",
);

describe("POS sin formato Carta/A4 visible", () => {
  test("el modal de venta y cotización POS solo expone el ticket térmico", () => {
    expect(CONFIRMACION).not.toContain("PDF Carta");
    expect(CONFIRMACION).not.toContain('"carta"');
    expect(CONFIRMACION).not.toContain('"carta-cotizacion"');
    expect(CONFIRMACION).not.toContain("CartaFacturaPOS");
    expect(CONFIRMACION).not.toContain("CartaCotizacionPOS");
    expect(CONFIRMACION).not.toContain("armarCartaFactura");
    expect(CONFIRMACION).not.toContain("armarCartaCotizacion");

    expect(CONFIRMACION).toContain("Imprimir ticket");
    expect(CONFIRMACION).toContain("TicketPos");
    expect(CONFIRMACION).toContain("ImpresionPos");
  });

  test("el detalle del historial POS no genera ni descarga Carta/A4", () => {
    expect(DETALLE).not.toContain("Descargar PDF");
    expect(DETALLE).not.toContain("factura-pdf");
    expect(DETALLE).not.toContain("facturaVentaAPdf");
    expect(DETALLE).not.toContain("descargarPdf");

    expect(DETALLE).toContain("Imprimir ticket");
    expect(DETALLE).toContain("Ver en Contabilidad");
  });
});

describe("formato Carta/A4 y ticket en Facturación ERP", () => {
  test("el detalle ERP conserva DocumentoPapel y pasa TicketPos a VistaDocumentoVenta", () => {
    expect(FACTURA_ERP).toContain("DocumentoPapel");
    expect(FACTURA_ERP).toContain("armarTicketFacturaVista");
    expect(FACTURA_ERP).toContain("TicketPos");
    expect(FACTURA_ERP).toMatch(/ticket=\{\{/);
    expect(FACTURA_ERP).toContain("<TicketPos payload={ticket} />");
    expect(FACTURA_ERP).toContain("<VistaDocumentoVenta");
  });
});
