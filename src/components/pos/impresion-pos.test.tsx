// @vitest-environment jsdom

import { act } from "react";

import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { armarTicketFactura } from "@/lib/pos/impresion";
import type { ResultadoImpresionDirecta } from "@/lib/pos/impresion-directa";
import { PLANTILLA_TICKET_DEFECTO } from "@/lib/pos/tipos";
import { armarVentaLocalResultado } from "@/lib/pos/venta-local";

import type { TrabajoImpresionDirectaPOS } from "./impresion-pos";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const qzMock = vi.hoisted(() => {
  const websocket = {
    isActive: vi.fn().mockReturnValue(false),
    connect: vi.fn().mockImplementation(async () => {
      websocket.isActive.mockReturnValue(true);
    }),
  };
  return {
    websocket,
    printers: {
      getDefault: vi.fn().mockResolvedValue("Térmica POS"),
      find: vi.fn().mockResolvedValue("Térmica POS"),
    },
    configs: {
      create: vi.fn((impresora: string, opciones: unknown) => ({ impresora, opciones })),
    },
    print: vi.fn().mockResolvedValue(undefined),
  };
});

// El dynamic import real entra por `default`; el acceso a nivel módulo también
// debe existir porque `extraerQzTray` inspecciona primero el namespace.
vi.mock("qz-tray", () => ({ ...qzMock, default: qzMock }));

const { HostImpresionDirectaPos } = await import("./impresion-pos");

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const raices: { root: Root; contenedor: HTMLDivElement }[] = [];

afterEach(async () => {
  for (const { root, contenedor } of raices.splice(0)) {
    await act(async () => root.unmount());
    contenedor.remove();
  }
  document.body.innerHTML = "";
  window.localStorage.clear();
  qzMock.print.mockClear();
  qzMock.configs.create.mockClear();
  qzMock.websocket.isActive.mockReturnValue(false);
});

function ventaFixture() {
  return armarVentaLocalResultado({
    id: "uuid-venta-host",
    ncf: "B0200000007",
    numeracion: { tipo_comprobante: "02", vence: "2027-12-31" },
    fecha: "2026-11-24",
    creadoEn: "2026-11-24T18:00:00.000Z",
    terminal: {
      id: "term-1",
      nombre: "Caja 1",
      plantilla_ticket: PLANTILLA_TICKET_DEFECTO,
      cuenta_efectivo_id: "cta-caja",
      cuenta_tarjeta_debito_id: null,
      cuenta_tarjeta_credito_id: null,
      cuenta_transferencia_id: null,
    },
    turno: { id: "turno-1", numero: 4 },
    empresa: null,
    cliente: { id: "cli-1", nombre: "CLIENTE PRUEBA", rnc_cedula: null },
    vendedor: null,
    cuentas: [{ id: "cta-caja", nombre: "Caja general" }],
    lineas: [
      {
        id: "lin-1",
        producto_id: "prod-1",
        producto_nombre: "MARTILLO",
        referencia: null,
        descripcion: "MARTILLO",
        cantidad: "2",
        unidad_id: null,
        unidad_nombre: "Unidad",
        factor_base: null,
        precio: "100.00",
        descuento_pct: "0",
        itbis_tasa: "18",
        impuesto_id: null,
        subtotal: "200.00",
        itbis: "36.00",
        total: "236.00",
      },
    ],
    pagos: [{ metodo: "efectivo", monto: "236.00", monto_recibido: "236.00" }],
    totales: { subtotal: "200.00", descuento: "0.00", itbis: "36.00", total: "236.00" },
    notas: null,
  });
}

function trabajoFixture(copias: 1 | 2): TrabajoImpresionDirectaPOS {
  const venta = ventaFixture();
  return {
    id: `trabajo-${copias}`,
    titulo: "factura-B0200000007",
    copias,
    anchoMm: 80,
    payload: armarTicketFactura(venta, PLANTILLA_TICKET_DEFECTO),
  };
}

async function renderizarHost(
  trabajos: TrabajoImpresionDirectaPOS[],
  onResultado: (id: string, resultado: ResultadoImpresionDirecta) => void,
) {
  const contenedor = document.createElement("div");
  document.body.appendChild(contenedor);
  const root = createRoot(contenedor);
  await act(async () => {
    root.render(<HostImpresionDirectaPos trabajos={trabajos} onResultado={onResultado} />);
  });
  raices.push({ root, contenedor });
  return contenedor;
}

async function esperar(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe("host persistente de impresión directa", () => {
  it("monta el ticket fuera de pantalla sin display:none ni visibility:hidden para serializar estilos computados", async () => {
    await renderizarHost([trabajoFixture(1)], () => undefined);

    const host = document.querySelector("[data-pos-host-impresion-directa]");
    expect(host, "El host persistente monta el trabajo en el documento").not.toBeNull();
    if (!(host instanceof HTMLElement)) throw new Error("host no es HTMLElement");

    expect(host.style.display).not.toBe("none");
    expect(host.style.visibility).not.toBe("hidden");
    expect(host.style.position).toBe("fixed");
    expect(host.style.left).toBe("-10000px");

    const texto = host.textContent ?? "";
    expect(texto, "El ticket renderizado es el mismo TicketPos de la venta").toContain("MARTILLO");
    expect(host.querySelector("[data-print-root]"), "El host no usa el canal manual data-print-root").toBeNull();

    await esperar(50);
  });

  it("flujo rápido (1 copia): envía exactamente un trabajo QZ y reporta enviada", async () => {
    const resultados: { id: string; estado: string; trabajos?: number }[] = [];
    await renderizarHost([trabajoFixture(1)], (id, resultado) => {
      resultados.push({ id, estado: resultado.estado, trabajos: "trabajos" in resultado ? resultado.trabajos : 0 });
    });
    await esperar(100);

    expect(qzMock.print, "El flujo rápido envía una sola copia directa").toHaveBeenCalledTimes(1);
    expect(qzMock.configs.create).toHaveBeenCalledWith(
      "Térmica POS",
      expect.objectContaining({ jobName: "factura-B0200000007" }),
    );
    expect(resultados).toEqual([{ id: "trabajo-1", estado: "enviada", trabajos: 1 }]);

    const datos = qzMock.print.mock.calls[0]?.[1] as { data: string }[] | undefined;
    expect(datos?.[0]?.data, "El HTML enviado contiene el ticket de la venta").toContain("MARTILLO");
  });

  it("flujo F9 (2 copias): envía dos trabajos QZ separados y reporta 2 trabajos", async () => {
    const resultados: { id: string; estado: string; trabajos?: number }[] = [];
    await renderizarHost([trabajoFixture(2)], (id, resultado) => {
      resultados.push({ id, estado: resultado.estado, trabajos: "trabajos" in resultado ? resultado.trabajos : 0 });
    });

    // La espera real entre copias es 1000 ms: el test la deja correr completa.
    await esperar(1400);

    expect(qzMock.print, "F9 envía dos trabajos de impresión separados").toHaveBeenCalledTimes(2);
    expect(resultados).toEqual([{ id: "trabajo-2", estado: "enviada", trabajos: 2 }]);
  }, 10000);

  it("QZ no disponible no se traga el fallo: onResultado reporta no-disponible para el fallback visible", async () => {
    qzMock.websocket.connect.mockImplementationOnce(async () => {
      throw new Error("websocket cerrado");
    });
    const resultados: { estado: string; motivo?: string }[] = [];
    await renderizarHost([trabajoFixture(1)], (_id, resultado) => {
      resultados.push({
        estado: resultado.estado,
        motivo: "motivo" in resultado ? resultado.motivo : undefined,
      });
    });
    await esperar(100);

    expect(qzMock.print, "Sin QZ no se envía ningún trabajo").not.toHaveBeenCalled();
    expect(resultados).toHaveLength(1);
    expect(resultados[0]?.estado).toBe("no-disponible");
    expect(resultados[0]?.motivo ?? "").toContain("QZ Tray no responde");
  });

  it("un error de qz.print llega tipificado a onResultado y la venta nunca se bloquea", async () => {
    qzMock.print.mockRejectedValueOnce(new Error("impresora apagada"));
    const resultados: { estado: string }[] = [];
    await renderizarHost([trabajoFixture(1)], (_id, resultado) => {
      resultados.push({ estado: resultado.estado });
    });
    await esperar(100);

    expect(resultados).toEqual([{ estado: "error" }]);
  });
});

describe("canal manual intacto", () => {
  it("ImpresionPos sigue imprimiendo por window.print y el host no toca ese canal", () => {
    const fuente = readFileSync(join(process.cwd(), "src", "components", "pos", "impresion-pos.tsx"), "utf8");
    expect(fuente, "El botón manual «Imprimir ticket» sigue usando window.print()").toContain("window.print()");
    expect(fuente, "El portal manual sigue montando data-print-root").toContain("data-print-root");
    expect(
      fuente.slice(0, fuente.indexOf("HostImpresionDirectaPos")),
      "La impresión directa no se mezcla con el componente manual ImpresionPos",
    ).not.toContain("imprimirTicketDirecto(");
  });
});
