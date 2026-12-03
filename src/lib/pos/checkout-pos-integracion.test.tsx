// @vitest-environment jsdom

import { act, useState } from "react";

import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CopiasImpresionDirecta, ResultadoImpresionDirecta } from "@/lib/pos/impresion-directa";
import { PLANTILLA_TICKET_DEFECTO, type VentaPOSResultado } from "@/lib/pos/tipos";

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), refresh: vi.fn() },
  completarVenta: vi.fn(),
  toastAdd: vi.fn(),
  carrito: {
    pestanas: [],
    activa: {
      id: "principal",
      nombre: "Venta principal",
      lineas: [
        {
          id: "linea-inicial",
          productoId: "66666666-6666-4666-8666-666666666666",
          descripcion: "MARTILLO",
          referencia: null,
          cantidad: "2",
          unidadId: null,
          unidadNombre: "Unidad",
          unidadBase: "Unidad",
          factorBase: null,
          precio: "100.00",
          precioBase: "100.00",
          precioManual: true,
          descuentoPct: "0",
          itbisTasa: "18",
          impuestoId: null,
          unidades: [],
          tipo: "producto",
        },
      ],
      contactoId: "33333333-3333-4333-8333-333333333333",
      listaPrecioId: "",
      numeracionId: "44444444-4444-4444-8444-444444444444",
      vendedorId: "",
      cotizacion: null,
    },
    hayLineas: true,
    agregarProducto: vi.fn(),
    actualizarLinea: vi.fn(),
    cambiarCantidad: vi.fn(),
    quitarLinea: vi.fn(),
    activarPestana: vi.fn(),
    nuevaPestana: vi.fn(),
    renombrarPestana: vi.fn(),
    eliminarPestana: vi.fn(),
    setContacto: vi.fn(),
    setLista: vi.fn(),
    setNumeracion: vi.fn(),
    setVendedor: vi.fn(),
    aplicarCotizacion: vi.fn(),
    quitarCotizacion: vi.fn(),
    vaciarPestana: vi.fn(),
    reiniciarTrasVenta: vi.fn(),
    cargarVentaOffline: vi.fn(() => false),
    aplicarPreciosDeLista: vi.fn(),
    cantidadDeProducto: vi.fn(() => 0),
    totales: { subtotal: "200.00", descuento: "0.00", itbis: "36.00", total: "236.00" },
  },
  offline: {
    ambito: "prueba-pos",
    estado: "online",
    pendientes: 0,
    porSubir: 0,
    fallidas: 0,
    operaciones: [],
    error: null,
    preparado: true,
    sesionRequerida: false,
    estadoProductos: "al-dia",
    estadoClientes: "al-dia",
    marcarCacheProductos: vi.fn(),
    marcarCacheClientes: vi.fn(),
    tokenRecargaCache: 0,
    recargarManual: vi.fn(async () => undefined),
    abrirPanel: vi.fn(),
    encolar: vi.fn(async (_tipo?: string, _payload?: unknown, _snapshot?: unknown) => ({})),
    reintentarOperacion: vi.fn(async () => undefined),
    descartarOperacion: vi.fn(async () => undefined),
    comprobarCierre: vi.fn(async () => ({ puedeCerrar: true, bloqueos: [], advertencias: [] })),
    conCierreSeguro: vi.fn(async (accion: () => Promise<unknown>) => accion()),
  },
}));

vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));

vi.mock("@/lib/pos/acciones", () => ({ completarVenta: mocks.completarVenta }));

vi.mock("@/components/ui/toast", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/toast")>();
  return { ...actual, toast: { add: mocks.toastAdd } };
});

vi.mock("@/app/(pos)/pos/_components/carrito-pos-provider", () => ({
  useCarritoPOS: () => mocks.carrito,
}));

vi.mock("@/app/(pos)/pos/_components/offline-pos-provider", () => ({
  useOfflinePOS: () => mocks.offline,
}));

const { CheckoutPos } = await import("@/app/(pos)/pos/_components/vender/checkout-pos");

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const IDS = {
  terminal: "11111111-1111-4111-8111-111111111111",
  turno: "55555555-5555-4555-8555-555555555555",
  cliente: "33333333-3333-4333-8333-333333333333",
  consumidorFinal: "22222222-2222-4222-8222-222222222222",
  numeracion: "44444444-4444-4444-8444-444444444444",
  caja: "77777777-7777-4777-8777-777777777777",
  factura: "99999999-9999-4999-8999-999999999999",
  facturaB: "88888888-8888-4888-8888-888888888888",
};

const NUMERACION = {
  id: IDS.numeracion,
  tipo_comprobante: "02",
  nombre: "Consumo",
  prefijo: "B02",
  siguiente: 7,
  hasta: null,
  vence: "2027-12-31",
  activa: true,
};

type ImprimirDirecta = (venta: VentaPOSResultado, copias: CopiasImpresionDirecta) => Promise<ResultadoImpresionDirecta>;

function CheckoutHarness({
  onImprimirDirecta,
  origenApertura = "rapido",
}: {
  onImprimirDirecta?: ImprimirDirecta;
  origenApertura?: "manual" | "rapido";
}) {
  const [abierto, setAbierto] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)}>
        Reabrir cobro
      </button>
      <CheckoutPos
        abierto={abierto}
        onCerrar={() => setAbierto(false)}
        terminal={{
          id: IDS.terminal,
          nombre: "Caja 1",
          contacto_defecto_id: IDS.consumidorFinal,
          cuenta_efectivo_id: IDS.caja,
          cuenta_tarjeta_debito_id: null,
          cuenta_tarjeta_credito_id: null,
          cuenta_transferencia_id: null,
        }}
        turno={{ id: IDS.turno, numero: 4 }}
        empresa={null}
        numeraciones={[NUMERACION]}
        cuentas={[{ id: IDS.caja, nombre: "Caja general" }]}
        contactos={[
          { id: IDS.consumidorFinal, nombre: "CONSUMIDOR FINAL", rnc_cedula: null },
          { id: IDS.cliente, nombre: "CLIENTE PRUEBA", rnc_cedula: null },
        ]}
        consumidorFinalId={IDS.consumidorFinal}
        plantillaTicket={PLANTILLA_TICKET_DEFECTO}
        onVerHistorial={() => undefined}
        origenApertura={origenApertura}
        onImprimirDirecta={onImprimirDirecta}
      />
    </>
  );
}

const raices: { root: Root; contenedor: HTMLDivElement }[] = [];

function diferida<T>() {
  let resolver: ((valor: T) => void) | undefined;
  const promise = new Promise<T>((resolve) => {
    resolver = resolve;
  });
  return {
    promise,
    resolver: (valor: T) => {
      if (!resolver) throw new Error("la promesa diferida no fue inicializada");
      resolver(valor);
    },
  };
}

async function esperarCiclo() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function escribir(input: HTMLInputElement, valor: string) {
  await act(async () => {
    const descriptor = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
    if (!descriptor?.set) throw new Error("jsdom no expone el setter de value");
    descriptor.set.call(input, valor);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

async function presionarEnter(elemento: Element) {
  await act(async () => {
    elemento.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
}

async function presionarMas(elemento: Element) {
  await act(async () => {
    elemento.dispatchEvent(new window.KeyboardEvent("keydown", { key: "+", bubbles: true, cancelable: true }));
  });
}

function dialogo(): HTMLElement {
  const elemento = document.body.querySelector<HTMLElement>('[data-slot="dialog-content"]');
  if (!elemento) throw new Error("no se renderizó el diálogo de cobro");
  return elemento;
}

function inputEfectivo(): HTMLInputElement {
  const input = document.body.querySelector<HTMLInputElement>("#efectivo-recibido");
  if (!input) throw new Error("no se renderizó el input de efectivo");
  return input;
}

async function renderizarCheckout(onImprimirDirecta?: ImprimirDirecta, origenApertura: "manual" | "rapido" = "rapido") {
  const contenedor = document.createElement("div");
  document.body.appendChild(contenedor);
  const root = createRoot(contenedor);
  await act(async () => {
    root.render(<CheckoutHarness onImprimirDirecta={onImprimirDirecta} origenApertura={origenApertura} />);
  });
  raices.push({ root, contenedor });
  await esperarCiclo();
  return contenedor;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.completarVenta.mockReset();
  mocks.offline.encolar.mockReset().mockImplementation(async () => ({}));
  Object.defineProperty(window.navigator, "onLine", { configurable: true, value: true });
});

afterEach(async () => {
  for (const { root, contenedor } of raices.splice(0)) {
    await act(async () => root.unmount());
    contenedor.remove();
  }
  document.body.innerHTML = "";
});

describe("integración real del checkout con Enter/+", () => {
  it("el origen rápido abre directamente en efectivo con el monto exacto enfocado", async () => {
    await renderizarCheckout();

    const input = inputEfectivo();
    expect(input.value).toBe("236.00");
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(input.value.length);
    expect(document.body.textContent).toContain("Cambiar método");
    expect(document.body.textContent).not.toContain("Otros métodos");
  });

  it("el origen manual sigue abriendo en la pantalla de métodos", async () => {
    await renderizarCheckout(undefined, "manual");

    expect(document.body.textContent).toContain("Otros métodos");
    expect(document.body.querySelector("#efectivo-recibido")).toBeNull();
  });

  it("la tecla más cobra desde la ventana directa de efectivo exacto", async () => {
    mocks.offline.encolar.mockImplementation(async (_tipo?: string, _payload?: unknown, snapshot?: unknown) => {
      if (typeof snapshot === "function") {
        (snapshot as (contexto: { uuid: string; folio: string }) => Record<string, unknown>)({
          uuid: IDS.factura,
          folio: "B0200000007",
        });
      }
      return {};
    });
    await renderizarCheckout();

    await presionarMas(inputEfectivo());
    await esperarCiclo();

    expect(document.body.textContent).toContain("¡Venta completada!");
    expect(mocks.offline.encolar).toHaveBeenCalledTimes(1);
  });

  it("con efectivo insuficiente Enter no cobra ni crea crédito; muestra feedback y el botón manual sigue habilitado", async () => {
    mocks.completarVenta.mockResolvedValue({ ok: false, error: "crédito rechazado en la prueba" });
    await renderizarCheckout();

    const input = inputEfectivo();
    expect(input.value).toBe("236.00");
    await escribir(input, "1.00");
    await presionarEnter(input);

    expect(mocks.offline.encolar, "Enter no llegó a la trayectoria de venta local").not.toHaveBeenCalled();
    expect(mocks.completarVenta, "Enter no llegó a la trayectoria remota de crédito").not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("El efectivo recibido no cubre el total");
    expect(document.body.textContent).toContain("cobro parcial o crédito usa el botón manual");

    const botonCobrar = [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((boton) =>
      boton.textContent?.trim().startsWith("Cobrar"),
    );
    if (!botonCobrar) throw new Error("no se renderizó el botón manual Cobrar");
    expect(botonCobrar.disabled, "el flujo manual deliberado de parcial/crédito no cambia").toBe(false);

    await act(async () => botonCobrar.click());
    await esperarCiclo();
    expect(mocks.completarVenta).toHaveBeenCalledTimes(1);
    const payload = mocks.completarVenta.mock.calls[0]?.[0] as { pagos?: { monto?: string; metodo?: string }[] };
    expect(payload.pagos?.[0]).toEqual(expect.objectContaining({ metodo: "efectivo", monto: "1.00" }));
  });

  it("si QZ falla después de cerrar la confirmación con Enter, el fallback se eleva al toast global", async () => {
    const impresion = diferida<ResultadoImpresionDirecta>();
    const onImprimirDirecta = vi.fn<ImprimirDirecta>(() => impresion.promise);
    mocks.offline.encolar.mockImplementation(async (_tipo?: string, _payload?: unknown, snapshot?: unknown) => {
      if (typeof snapshot === "function") {
        (snapshot as (contexto: { uuid: string; folio: string }) => Record<string, unknown>)({
          uuid: IDS.factura,
          folio: "B0200000007",
        });
      }
      return {};
    });
    await renderizarCheckout(onImprimirDirecta);

    await presionarEnter(inputEfectivo());
    await esperarCiclo();

    expect(document.body.textContent).toContain("¡Venta completada!");
    expect(onImprimirDirecta).toHaveBeenCalledTimes(1);
    expect(onImprimirDirecta).toHaveBeenCalledWith(expect.objectContaining({ factura: expect.any(Object) }), 1);

    await presionarEnter(dialogo());
    await esperarCiclo();
    expect(document.body.querySelector('[data-slot="dialog-content"]'), "la confirmación ya quedó cerrada").toBeNull();

    await act(async () => {
      impresion.resolver({ estado: "no-disponible", motivo: "QZ Tray no responde en esta PC." });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mocks.toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "warning",
        title: "La venta se guardó, pero la impresión automática no se envió.",
        description: expect.stringContaining("Reimprime el ticket desde el Historial."),
      }),
    );
  });

  it("un fallo tardío de la venta A no aparece inline en la confirmación de la venta B", async () => {
    const impresionA = diferida<ResultadoImpresionDirecta>();
    const impresionB = diferida<ResultadoImpresionDirecta>();
    let trabajo = 0;
    const onImprimirDirecta = vi.fn<ImprimirDirecta>(() => {
      trabajo += 1;
      return (trabajo === 1 ? impresionA : impresionB).promise;
    });
    let ventasEncoladas = 0;
    mocks.offline.encolar.mockImplementation(async (_tipo?: string, _payload?: unknown, snapshot?: unknown) => {
      ventasEncoladas += 1;
      if (typeof snapshot === "function") {
        (snapshot as (contexto: { uuid: string; folio: string }) => Record<string, unknown>)({
          uuid: ventasEncoladas === 1 ? IDS.factura : IDS.facturaB,
          folio: ventasEncoladas === 1 ? "B0200000007" : "B0200000008",
        });
      }
      return {};
    });
    await renderizarCheckout(onImprimirDirecta);

    await presionarEnter(inputEfectivo());
    await esperarCiclo();
    expect(document.body.textContent).toContain("B0200000007");

    await presionarEnter(dialogo());
    await esperarCiclo();
    const botonReabrir = [...document.body.querySelectorAll<HTMLButtonElement>("button")].find(
      (boton) => boton.textContent?.trim() === "Reabrir cobro",
    );
    if (!botonReabrir) throw new Error("no se renderizó el control para reabrir el cobro");
    await act(async () => botonReabrir.click());
    await esperarCiclo();

    await presionarEnter(inputEfectivo());
    await esperarCiclo();
    expect(document.body.textContent).toContain("B0200000008");
    expect(onImprimirDirecta).toHaveBeenCalledTimes(2);

    await act(async () => {
      impresionA.resolver({ estado: "no-disponible", motivo: "QZ Tray no responde en esta PC." });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(
      document.body.textContent,
      "el fallo tardío de la venta A no contamina la confirmación de la venta B",
    ).not.toContain("Usa «Imprimir ticket».");
    expect(mocks.toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "warning",
        title: "La venta se guardó, pero la impresión automática no se envió.",
      }),
    );

    await act(async () => {
      impresionB.resolver({ estado: "no-disponible", motivo: "QZ Tray no responde en esta PC." });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(
      document.body.textContent,
      "el fallo de la venta B sí sigue apareciendo en su propia confirmación",
    ).toContain("Usa «Imprimir ticket».");
  });
});
