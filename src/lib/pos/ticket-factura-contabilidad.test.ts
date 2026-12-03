import { describe, expect, test } from "vitest";

import type { FacturaVista } from "@/lib/facturacion/tipos";

import { armarTicketFacturaVista, type FilaTicketPOS } from "./impresion";

function valor(filas: readonly FilaTicketPOS[], etiqueta: string): string | undefined {
  return filas.find((fila) => fila.etiqueta === etiqueta)?.valor;
}

function lineasLegibles(ticket: ReturnType<typeof armarTicketFacturaVista>): string[] {
  return ticket.encabezado.lineas.map((linea) => linea.replace(/\u00A0/g, " "));
}

function facturaVistaEjemplo(): FacturaVista {
  return {
    factura: {
      id: "33333333-3333-4333-8333-333333333333",
      numero: 15,
      ncf: "B0200000015",
      tipo_comprobante: "02",
      contacto_id: "44444444-4444-4444-8444-444444444444",
      fecha: "2026-11-20",
      vencimiento: "2026-11-20",
      total: 236,
      pagado: 236,
      credito: 0,
      retenido: 0,
      estado: "pagada",
      subtotal: 200,
      descuento: 0,
      itbis: 36,
      otros_impuestos: 0,
      propina: 0,
      notas: null,
      terminos: null,
      pie: null,
      asiento_id: null,
      vendedor_id: null,
      centro_costo_id: null,
      creado_en: "2026-11-20T15:10:00-04:00",
      origen: "pos",
      turno_id: null,
      almacen_id: null,
      monto_recibido: 250,
      cambio: 14,
    },
    lineas: [
      {
        id: "66666666-6666-4666-8666-666666666666",
        producto_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        descripcion: "Destornillador Phillips",
        cantidad: 2,
        precio: 100,
        descuento_pct: 0,
        itbis_tasa: 18,
        impuesto_id: null,
        unidad_id: null,
        unidad_nombre: "Unidad",
        factor_base: 1,
        subtotal: 200,
        itbis: 36,
        total: 236,
      },
    ],
    impuestos: [],
    contacto: {
      id: "44444444-4444-4444-8444-444444444444",
      nombre: "Clínica Unión",
      rnc_cedula: "130999888",
      direccion: "Av. Salud 10, Santiago",
      telefono: null,
      tipo_identificacion: "rnc",
    },
    empresa: {
      id: 1,
      nombre: "Medoxigas ALC, SRL",
      rnc: "131234567",
      direccion: "Av. Duarte 125, Santiago",
      telefono: "809-555-0101",
      correo: "ventas@medoxigas.test",
      logo_url: "https://cdn.test/logo.png",
    },
    asiento: { asiento: null, lineas: [] },
    ncfVence: "2027-03-31",
    pagos: [
      {
        id: "77777777-7777-4777-8777-777777777777",
        numero: 8,
        fecha: "2026-11-20",
        metodo: "efectivo",
        monto: 236,
        estado: "activo",
      },
    ],
    notasCredito: [],
    notasDebito: [],
    adjuntos: [],
    cotizacionOrigen: null,
    envio: null,
  };
}

describe("armarTicketFacturaVista", () => {
  test("arma el ticket POS de 80 mm desde la factura ERP con los datos fiscales y de cobro", () => {
    const ticket = armarTicketFacturaVista(facturaVistaEjemplo());
    const encabezado = lineasLegibles(ticket);

    expect(ticket.tipo).toBe("factura");
    expect(ticket.diseno.ancho_mm).toBe(80);
    expect(ticket.diseno.columnas).toBe("dos");
    expect(ticket.encabezado.titulo).toBe("Factura de Consumo");
    expect(ticket.encabezado.empresa).toContain("Medoxigas ALC, SRL");
    expect(encabezado).toContain("NCF B0200000015");
    expect(encabezado).toContain("Fecha: 20/11/2026 3:10 pm");
    expect(encabezado).toContain("Tipo de pago: Contado");
    expect(encabezado).toContain("Método de pago: Efectivo");
    expect(encabezado).toContain("Vencimiento: 20/11/2026");
    expect(encabezado).toContain("Vence NCF: 31/03/2027");
    expect(ticket.cliente.nombre).toBe("Clínica Unión");
    expect(ticket.cliente.lineas).toContain("RNC: 130999888");
    expect(ticket.cliente.lineas).toContain("Av. Salud 10, Santiago");
    expect(ticket.lineas[0]?.detalle).toBe("2 Unidad x 118.00");
    expect(ticket.lineas[0]?.total).toBe("236.00");
    expect(valor(ticket.totales, "Subtotal Exento")).toBe("RD$0.00");
    expect(valor(ticket.totales, "Subtotal Gravado")).toBe("RD$200.00");
    expect(valor(ticket.totales, "ITBIS 18%")).toBe("RD$36.00");
    expect(valor(ticket.totales, "Total")).toBe("RD$236.00");
    expect(ticket.pagos).toEqual([
      { etiqueta: "Total recibido", valor: "RD$250.00" },
      { etiqueta: "Cambio", valor: "RD$14.00" },
    ]);
    expect(valor(ticket.resumen, "Total de líneas")).toBe("1");
    expect(valor(ticket.resumen, "Total de productos")).toBe("2");
  });

  test("marca una factura anulada sin alterar sus montos", () => {
    const vista = facturaVistaEjemplo();
    const ticket = armarTicketFacturaVista({
      ...vista,
      factura: { ...vista.factura, estado: "anulada" },
    });

    expect(ticket.anulada).toBe(true);
    expect(ticket.encabezado.anulada).toBe(true);
    expect(valor(ticket.totales, "Total")).toBe("RD$236.00");
  });

  test("una factura a crédito muestra tipo de pago, pagado y saldo", () => {
    const vista = facturaVistaEjemplo();
    const ticket = armarTicketFacturaVista({
      ...vista,
      factura: {
        ...vista.factura,
        estado: "abierta",
        vencimiento: "2026-12-20",
        pagado: 100,
        monto_recibido: 100,
        cambio: 0,
      },
      pagos: [
        {
          id: "77777777-7777-4777-8777-777777777777",
          numero: 8,
          fecha: "2026-11-20",
          metodo: "efectivo",
          monto: 100,
          estado: "activo",
        },
      ],
    });

    expect(ticket.encabezado.lineas).toContain("Tipo de pago: Crédito");
    expect(valor(ticket.totales, "Pagado")).toBe("RD$100.00");
    expect(valor(ticket.totales, "Saldo")).toBe("RD$136.00");
    expect(ticket.pagos).toEqual([{ etiqueta: "Total recibido", valor: "RD$100.00" }]);
  });

  test("un cheque de Contabilidad no se disfraza de transferencia en el ticket", () => {
    const vista = facturaVistaEjemplo();
    const ticket = armarTicketFacturaVista({
      ...vista,
      factura: { ...vista.factura, monto_recibido: null, cambio: null },
      pagos: [
        {
          id: "77777777-7777-4777-8777-777777777777",
          numero: 8,
          fecha: "2026-11-20",
          metodo: "cheque",
          monto: 236,
          estado: "activo",
        },
      ],
    });

    expect(ticket.encabezado.lineas).toContain("Método de pago: Cheque");
    expect(ticket.pagos).toEqual([{ etiqueta: "Total recibido", valor: "RD$236.00" }]);
  });

  test("incluye el QR e-CF solo cuando el envío ya trae código y URL", () => {
    const vista = facturaVistaEjemplo();
    const ticket = armarTicketFacturaVista({
      ...vista,
      factura: { ...vista.factura, ncf: "E310000000001", tipo_comprobante: "31" },
      envio: {
        id: "envio-1",
        rnc_emisor: "131234567",
        documento_tipo: "factura",
        documento_id: vista.factura.id,
        tipo_ecf: "31",
        encf: "E310000000001",
        es_rfce: false,
        ambiente: "certecf",
        estado: "aceptado",
        track_id: "track-1",
        codigo_seguridad: "ABC123",
        url_qr: "https://dgii.test/qr",
        fecha_hora_firma: "20-11-2026 15:10:00",
        mensajes: null,
        intentos: 1,
        ultimo_intento_at: null,
        updated_at: "2026-11-20T15:10:00-04:00",
      },
    });

    expect(ticket.ecf).toEqual({
      codigoSeguridad: "ABC123",
      fechaHoraFirma: "20-11-2026 15:10:00",
      urlQr: "https://dgii.test/qr",
    });
  });

  test("el payload que cruza la frontera RSC del ERP es serializable", () => {
    const ticket = armarTicketFacturaVista(facturaVistaEjemplo());

    expect(() => structuredClone(ticket)).not.toThrow();
    expect(structuredClone(ticket)).toEqual(ticket);
  });
});
