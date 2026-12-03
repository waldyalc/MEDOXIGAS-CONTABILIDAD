// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";

import type { PagoPOSArmado } from "./calculo";
import {
  conTimeoutConsultaPOS,
  copiasImpresionCheckoutPOS,
  type EjecutarCobroPOSInput,
  ejecutarCobroPOS,
  esObjetoBloqueadoParaEnterPOS,
  esPagoEfectivoExactoPOS,
  motivoFallbackImpresionDirecta,
  pagosEfectivoExactoPOS,
  resolverAceptarCatalogoPOS,
  resolverEnterCatalogoPOS,
  resolverEnterCheckoutPOS,
  resolverEnterScannerPOS,
  vistaInicialCheckoutPOS,
} from "./flujo-rapido";
import { PLANTILLA_TICKET_DEFECTO, type VentaPOSResultado } from "./tipos";
import { armarVentaLocalResultado } from "./venta-local";

/**
 * Candados del flujo rápido de teclado del POS (scanner/+/F8/F9) y de la
 * trayectoria única de cobro. La máquina es pura: estos tests son la
 * especificación exacta de qué hace cada tecla en cada estado y qué copias envía cada flujo.
 */

// ---------------------------------------------------------------------------
// Máquina de Enter en el catálogo: exclusivamente scanner
// ---------------------------------------------------------------------------

describe("máquina de Enter en catálogo reservada al scanner", () => {
  it("un código numérico se busca por coincidencia exacta y nunca abre cobro", () => {
    expect(resolverEnterCatalogoPOS({ texto: "7501000100" })).toEqual({
      tipo: "buscar-codigo",
      codigo: "7501000100",
    });
  });

  it("un código alfanumérico de scanner también se busca por coincidencia exacta", () => {
    expect(resolverEnterCatalogoPOS({ texto: "ABC-7501" })).toEqual({ tipo: "buscar-codigo", codigo: "ABC-7501" });
  });

  it("Enter vacío o demasiado corto no acepta producto ni abre cobro", () => {
    expect(resolverEnterCatalogoPOS({ texto: "" })).toEqual({ tipo: "ignorar" });
    expect(resolverEnterCatalogoPOS({ texto: "7" })).toEqual({ tipo: "ignorar" });
  });
});

// ---------------------------------------------------------------------------
// Máquina de «+» en el catálogo
// ---------------------------------------------------------------------------

describe("máquina de aceptar catálogo con la tecla más", () => {
  it("el producto resaltado siempre tiene prioridad, incluso con texto numérico o buscador vacío", () => {
    expect(
      resolverAceptarCatalogoPOS({ texto: "123456", cantidadResultados: 3, resaltado: 1, puedeCobrar: true }),
    ).toEqual({ tipo: "agregar-resaltado", indice: 1 });
    expect(resolverAceptarCatalogoPOS({ texto: "", cantidadResultados: 3, resaltado: 0, puedeCobrar: true })).toEqual({
      tipo: "agregar-resaltado",
      indice: 0,
    });
  });

  it("el resultado único con texto tiene prioridad sobre el código y sobre abrir cobro", () => {
    expect(
      resolverAceptarCatalogoPOS({ texto: "martillo", cantidadResultados: 1, resaltado: -1, puedeCobrar: true }),
    ).toEqual({ tipo: "agregar-unico", indice: 0 });
  });

  it("el código de barras numérico se busca y nunca abre el cobro", () => {
    expect(
      resolverAceptarCatalogoPOS({ texto: "7501000100", cantidadResultados: 0, resaltado: -1, puedeCobrar: true }),
    ).toEqual({ tipo: "buscar-codigo", codigo: "7501000100" });
  });

  it("un texto corto numérico no es código de barras", () => {
    expect(
      resolverAceptarCatalogoPOS({ texto: "123", cantidadResultados: 0, resaltado: -1, puedeCobrar: true }),
    ).toEqual({ tipo: "ignorar" });
  });

  it("buscador vacío abre el cobro rápido solo si la venta puede cobrarse", () => {
    expect(resolverAceptarCatalogoPOS({ texto: "", cantidadResultados: 5, resaltado: -1, puedeCobrar: true })).toEqual({
      tipo: "abrir-checkout",
    });
    expect(
      resolverAceptarCatalogoPOS({ texto: "   ", cantidadResultados: 5, resaltado: -1, puedeCobrar: true }),
    ).toEqual({ tipo: "abrir-checkout" });
  });

  it("buscador vacío no abre el cobro cuando la venta está bloqueada", () => {
    expect(resolverAceptarCatalogoPOS({ texto: "", cantidadResultados: 5, resaltado: -1, puedeCobrar: false })).toEqual(
      {
        tipo: "ignorar",
      },
    );
  });

  it("texto sin resultados ni código no hace nada", () => {
    expect(
      resolverAceptarCatalogoPOS({ texto: "xyz no existe", cantidadResultados: 0, resaltado: -1, puedeCobrar: true }),
    ).toEqual({ tipo: "ignorar" });
  });
});

// ---------------------------------------------------------------------------
// Vista inicial del checkout según su origen
// ---------------------------------------------------------------------------

describe("vista inicial del checkout por origen", () => {
  it("el flujo rápido de la tecla más entra directo al detalle de efectivo", () => {
    expect(vistaInicialCheckoutPOS("rapido")).toBe("detalle");
  });

  it("F8 o el clic manual conservan la pantalla de métodos", () => {
    expect(vistaInicialCheckoutPOS("manual")).toBe("metodos");
  });
});

// ---------------------------------------------------------------------------
// Máquina de Enter dentro del checkout
// ---------------------------------------------------------------------------

describe("máquina de Enter en checkout", () => {
  const base = { ventaRegistrada: false, enviando: false, vista: "metodos" as const, modo: "efectivo" as const };

  it("en la pantalla de métodos elige efectivo", () => {
    expect(resolverEnterCheckoutPOS({ ...base, ctaDeshabilitado: true })).toEqual({ tipo: "elegir-efectivo" });
  });

  it("en detalle efectivo cobra cuando el CTA está habilitado", () => {
    expect(resolverEnterCheckoutPOS({ ...base, vista: "detalle", modo: "efectivo", ctaDeshabilitado: false })).toEqual({
      tipo: "cobrar-efectivo",
    });
  });

  it("en detalle efectivo no cobra con el CTA deshabilitado", () => {
    expect(resolverEnterCheckoutPOS({ ...base, vista: "detalle", modo: "efectivo", ctaDeshabilitado: true })).toEqual({
      tipo: "ignorar",
    });
  });

  it("en detalle efectivo con monto insuficiente no cobra: exige decisión manual para parcial/crédito", () => {
    expect(
      resolverEnterCheckoutPOS({
        ...base,
        vista: "detalle",
        modo: "efectivo",
        ctaDeshabilitado: false,
        efectivoInsuficiente: true,
      }),
    ).toEqual({ tipo: "efectivo-insuficiente" });
  });

  it("en detalle de otros métodos no cobra: tarjeta/transferencia/combinado/crédito no son flujo rápido", () => {
    for (const modo of ["tarjeta", "transferencia", "combinado", "credito"] as const) {
      expect(resolverEnterCheckoutPOS({ ...base, vista: "detalle", modo, ctaDeshabilitado: false })).toEqual({
        tipo: "ignorar",
      });
    }
  });

  it("con la venta registrada inicia nueva venta", () => {
    expect(resolverEnterCheckoutPOS({ ...base, ventaRegistrada: true, ctaDeshabilitado: false })).toEqual({
      tipo: "nueva-venta",
    });
  });

  it("mientras se envía no hace nada", () => {
    expect(
      resolverEnterCheckoutPOS({
        ...base,
        enviando: true,
        vista: "detalle",
        modo: "efectivo",
        ctaDeshabilitado: false,
      }),
    ).toEqual({ tipo: "ignorar" });
  });
});

// ---------------------------------------------------------------------------
// Scanner / código de barras
// ---------------------------------------------------------------------------

describe("Enter del scanner", () => {
  it("un buffer de 2+ caracteres es un código", () => {
    expect(resolverEnterScannerPOS("7501000100")).toEqual({ tipo: "codigo", codigo: "7501000100" });
    expect(resolverEnterScannerPOS("ab")).toEqual({ tipo: "codigo", codigo: "ab" });
  });

  it("buffer vacío o de un carácter no es código ni abre checkout", () => {
    expect(resolverEnterScannerPOS("")).toEqual({ tipo: "sin-codigo" });
    expect(resolverEnterScannerPOS("7")).toEqual({ tipo: "sin-codigo" });
  });
});

describe("timeout cancelable de la consulta de código", () => {
  it("al abortar limpia el temporizador y descarta la respuesta tardía", async () => {
    vi.useFakeTimers();
    try {
      const controlador = new AbortController();
      let resolver: ((valor: string) => void) | undefined;
      const promesa = new Promise<string>((resolve) => {
        resolver = resolve;
      });
      const carrera = conTimeoutConsultaPOS(promesa, 20, controlador.signal);

      expect(vi.getTimerCount()).toBe(1);
      controlador.abort();
      await expect(carrera).resolves.toEqual({ tipo: "cancelada" });
      expect(vi.getTimerCount()).toBe(0);

      if (!resolver) throw new Error("la promesa de prueba no quedó inicializada");
      resolver("tarde");
      await vi.advanceTimersByTimeAsync(50);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

// ---------------------------------------------------------------------------
// Guarda de objetivo: inputs, selects, textarea y modales ajenos
// ---------------------------------------------------------------------------

describe("objetos bloqueados para Enter", () => {
  function dentroDe(html: string, selector: string): Element {
    const contenedor = document.createElement("div");
    contenedor.innerHTML = html;
    const elemento = contenedor.querySelector(selector);
    if (!elemento) throw new Error(`no se encontró ${selector}`);
    return elemento;
  }

  it("textarea, select y contenteditable siempre bloquean", () => {
    const textarea = dentroDe("<textarea id='t'></textarea>", "#t");
    expect(esObjetoBloqueadoParaEnterPOS(textarea, { permitirBotones: true, permitirInputCobro: true })).toBe(true);

    const select = dentroDe("<select id='s'><option></option></select>", "#s");
    expect(esObjetoBloqueadoParaEnterPOS(select, { permitirBotones: true, permitirInputCobro: true })).toBe(true);

    const editable = dentroDe("<div id='e' contenteditable='true'>x</div>", "#e");
    expect(esObjetoBloqueadoParaEnterPOS(editable, { permitirBotones: true, permitirInputCobro: true })).toBe(true);
  });

  it("selects y combobox de la UI bloquean aunque sean botones por dentro", () => {
    const trigger = dentroDe("<button id='st' data-slot='select-trigger'>Banco</button>", "#st");
    expect(esObjetoBloqueadoParaEnterPOS(trigger, { permitirBotones: true, permitirInputCobro: true })).toBe(true);

    const combobox = dentroDe("<div id='cb' role='combobox'>Cliente</div>", "#cb");
    expect(esObjetoBloqueadoParaEnterPOS(combobox, { permitirBotones: true, permitirInputCobro: true })).toBe(true);
  });

  it("inputs bloquean salvo el input explícito de cobro en efectivo", () => {
    const inputMonto = dentroDe("<input id='m' inputmode='decimal'>", "#m");
    expect(esObjetoBloqueadoParaEnterPOS(inputMonto, { permitirBotones: true, permitirInputCobro: true })).toBe(true);

    const inputCobro = dentroDe("<input id='e' data-pos-enter-cobrar inputmode='decimal'>", "#e");
    expect(esObjetoBloqueadoParaEnterPOS(inputCobro, { permitirBotones: true, permitirInputCobro: true })).toBe(false);
    expect(esObjetoBloqueadoParaEnterPOS(inputCobro, { permitirBotones: true })).toBe(true);
  });

  it("botones bloquean en catálogo pero no dentro del checkout", () => {
    const boton = dentroDe("<button id='b'>Cobrar</button>", "#b");
    expect(esObjetoBloqueadoParaEnterPOS(boton)).toBe(true);
    expect(esObjetoBloqueadoParaEnterPOS(boton, { permitirBotones: true, permitirInputCobro: true })).toBe(false);
  });

  it("«Cancelar», la X del diálogo y lo marcado con data-pos-enter-ignore conservan su acción nativa", () => {
    const cancelar = dentroDe("<button id='c' data-pos-enter-ignore>Cancelar</button>", "#c");
    expect(esObjetoBloqueadoParaEnterPOS(cancelar, { permitirBotones: true, permitirInputCobro: true })).toBe(true);

    const equis = dentroDe("<button id='x' data-slot='dialog-close'>×</button>", "#x");
    expect(esObjetoBloqueadoParaEnterPOS(equis, { permitirBotones: true, permitirInputCobro: true })).toBe(true);
  });

  it("un div o el propio contenido del diálogo no bloquean", () => {
    const div = dentroDe("<div id='d'>contenido</div>", "#d");
    expect(esObjetoBloqueadoParaEnterPOS(div, { permitirBotones: true, permitirInputCobro: true })).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Copias por flujo: «+» = 1 exacta, manual = ninguna, F9 = exacta x2
// ---------------------------------------------------------------------------

describe("copias de impresión directa por flujo", () => {
  const total = "236.00";

  it("pagosEfectivoExactoPOS arma el pago F9: monto y recibido exactos al total", () => {
    expect(pagosEfectivoExactoPOS(total)).toEqual([{ metodo: "efectivo", monto: total, monto_recibido: total }]);
  });

  it("efectivo exacto es un único pago cuyo monto cubre el total; el cambio no lo descarta", () => {
    expect(esPagoEfectivoExactoPOS([{ metodo: "efectivo", monto: total, monto_recibido: total }], total)).toBe(true);
    expect(esPagoEfectivoExactoPOS([{ metodo: "efectivo", monto: total, monto_recibido: "300.00" }], total)).toBe(true);
  });

  it("crédito, combinado, tarjeta o cobro parcial no son efectivo exacto", () => {
    expect(esPagoEfectivoExactoPOS([], total)).toBe(false);
    expect(esPagoEfectivoExactoPOS([{ metodo: "tarjeta_credito", monto: total }], total)).toBe(false);
    expect(esPagoEfectivoExactoPOS([{ metodo: "efectivo", monto: "100.00", monto_recibido: "100.00" }], total)).toBe(
      false,
    );
    expect(
      esPagoEfectivoExactoPOS(
        [
          { metodo: "efectivo", monto: "200.00" },
          { metodo: "transferencia", monto: "36.00" },
        ],
        total,
      ),
    ).toBe(false);
  });

  it("origen manual (F8/clic) nunca autoimprime aunque sea efectivo exacto", () => {
    const pagos: PagoPOSArmado[] = [{ metodo: "efectivo", monto: total, monto_recibido: total }];
    expect(copiasImpresionCheckoutPOS("manual", pagos, total)).toBeNull();
  });

  it("origen rápido («+») con efectivo exacto imprime 1 copia; con otro método no imprime", () => {
    const exacto: PagoPOSArmado[] = [{ metodo: "efectivo", monto: total, monto_recibido: total }];
    expect(copiasImpresionCheckoutPOS("rapido", exacto, total)).toBe(1);

    const conCambio: PagoPOSArmado[] = [{ metodo: "efectivo", monto: total, monto_recibido: "500.00" }];
    expect(copiasImpresionCheckoutPOS("rapido", conCambio, total)).toBe(1);

    const tarjeta: PagoPOSArmado[] = [{ metodo: "tarjeta_credito", monto: total }];
    expect(copiasImpresionCheckoutPOS("rapido", tarjeta, total)).toBeNull();

    expect(copiasImpresionCheckoutPOS("rapido", [], total)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Fallback visible de impresión directa
// ---------------------------------------------------------------------------

describe("fallback visible de impresión directa", () => {
  it("devuelve null cuando el trabajo se envió", () => {
    expect(motivoFallbackImpresionDirecta({ estado: "enviada", impresora: "XP-80", trabajos: 1 })).toBeNull();
  });

  it("expone el motivo de no-disponible y el mensaje de error sin tragarlos", () => {
    expect(motivoFallbackImpresionDirecta({ estado: "no-disponible", motivo: "QZ Tray no responde en esta PC." })).toBe(
      "QZ Tray no responde en esta PC.",
    );
    expect(motivoFallbackImpresionDirecta({ estado: "error", mensaje: "sin impresora" })).toBe("sin impresora");
  });
});

// ---------------------------------------------------------------------------
// Trayectoria única de cobro (checkout manual, Enter rápido y F9)
// ---------------------------------------------------------------------------

const IDS = {
  terminal: "11111111-1111-4111-8111-111111111111",
  contactoDefecto: "22222222-2222-4222-8222-222222222222",
  cliente: "33333333-3333-4333-8333-333333333333",
  numeracion: "44444444-4444-4444-8444-444444444444",
  turno: "55555555-5555-4555-8555-555555555555",
  producto: "66666666-6666-4666-8666-666666666666",
  caja: "77777777-7777-4777-8777-777777777777",
  cotizacion: "88888888-8888-4888-8888-888888888888",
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

const LINEA = {
  id: "lin-1",
  productoId: IDS.producto,
  descripcion: "MARTILLO",
  referencia: null,
  cantidad: "2",
  unidadId: null,
  unidadNombre: "Unidad",
  factorBase: null,
  precio: "100.00",
  precioManual: true,
  descuentoPct: "0",
  itbisTasa: "18",
  impuestoId: null,
};

const TOTALES = { subtotal: "200.00", descuento: "0.00", itbis: "36.00", total: "236.00" };

function entradaBase(): EjecutarCobroPOSInput {
  return {
    terminal: {
      id: IDS.terminal,
      nombre: "Caja 1",
      contacto_defecto_id: IDS.contactoDefecto,
      cuenta_efectivo_id: IDS.caja,
      cuenta_tarjeta_debito_id: null,
      cuenta_tarjeta_credito_id: null,
      cuenta_transferencia_id: null,
      plantilla_ticket: PLANTILLA_TICKET_DEFECTO,
    },
    turno: { id: IDS.turno, numero: 4 },
    empresa: null,
    numeraciones: [NUMERACION],
    cuentas: [{ id: IDS.caja, nombre: "Caja general" }],
    contactos: [
      { id: IDS.contactoDefecto, nombre: "CONSUMIDOR FINAL", rnc_cedula: null },
      { id: IDS.cliente, nombre: "CLIENTE PRUEBA", rnc_cedula: null },
    ],
    consumidorFinalId: IDS.contactoDefecto,
    activa: {
      lineas: [LINEA],
      contactoId: IDS.cliente,
      listaPrecioId: "",
      numeracionId: IDS.numeracion,
      cotizacion: null,
    },
    totales: TOTALES,
    pagos: pagosEfectivoExactoPOS(TOTALES.total),
    notas: "",
    fecha: "2026-11-24",
    enLinea: true,
    estadoConexion: "online",
    encolar: async () => ({}),
    completarVenta: async () => ({ ok: false, error: "no debió llamarse" }),
  };
}

interface LlamadaEncolar {
  payload: Record<string, unknown>;
  snapshot: Record<string, unknown>;
  opciones: unknown;
}

function crearEncolarMock() {
  const llamadas: LlamadaEncolar[] = [];
  const encolar: EjecutarCobroPOSInput["encolar"] = async (_tipo, payload, snapshot, opciones) => {
    const resuelto = typeof snapshot === "function" ? snapshot({ uuid: "uuid-op-1", folio: "B0200000007" }) : snapshot;
    llamadas.push({ payload: payload as Record<string, unknown>, snapshot: resuelto, opciones });
    return { uuid: "uuid-op-1" };
  };
  return { llamadas, encolar };
}

function ventaServidorFixture(): VentaPOSResultado {
  return armarVentaLocalResultado({
    id: "uuid-servidor",
    ncf: "B0200000008",
    numeracion: NUMERACION,
    fecha: "2026-11-24",
    creadoEn: "2026-11-24T18:00:00.000Z",
    terminal: entradaBase().terminal,
    turno: { id: IDS.turno, numero: 4 },
    empresa: null,
    cliente: { id: IDS.cliente, nombre: "CLIENTE PRUEBA", rnc_cedula: null },
    vendedor: null,
    cuentas: [{ id: IDS.caja, nombre: "Caja general" }],
    lineas: [],
    pagos: [],
    totales: TOTALES,
    notas: null,
  });
}

describe("ejecutarCobroPOS — trayectoria única", () => {
  it("contado en efectivo exacto va local-first: encola con NCF local y no toca el servidor", async () => {
    const entrada = entradaBase();
    const { llamadas, encolar } = crearEncolarMock();
    const completarVenta = vi.fn(async () => ({ ok: false as const, error: "no debió llamarse" }));

    const resultado = await ejecutarCobroPOS({ ...entrada, encolar, completarVenta });

    expect(resultado.tipo).toBe("guardada");
    expect(resultado.tipo === "guardada" && resultado.origen).toBe("local");
    expect(completarVenta).not.toHaveBeenCalled();
    expect(llamadas).toHaveLength(1);

    const llamada = llamadas[0];
    if (!llamada) throw new Error("encolar no fue llamado");
    expect(llamada.payload.vendedor_id).toBeNull();
    expect(llamada.payload.terminal_id).toBe(IDS.terminal);
    expect(llamada.payload.contacto_id).toBe(IDS.cliente);
    // El payload encolado es el validado por esquemaVenta, que normaliza el decimal textual.
    expect(llamada.payload.pagos).toEqual([{ metodo: "efectivo", monto: "236", monto_recibido: "236" }]);
    expect(Array.isArray(llamada.payload.lineas)).toBe(true);

    const snapshot = llamada.snapshot as {
      pestana: { vendedorId: string };
      venta: VentaPOSResultado;
      numeracion: { id: string; prefijo: string };
      ticket: { cambio: string; recibido: string };
    };
    expect(snapshot.pestana.vendedorId).toBe("");
    expect(snapshot.venta.factura.ncf).toBe("B0200000007");
    expect(snapshot.numeracion).toEqual({ id: IDS.numeracion, prefijo: "B02" });
    expect(snapshot.ticket.recibido).toBe("236.00");

    if (resultado.tipo !== "guardada") throw new Error("la venta debió guardarse");
    expect(resultado.venta.factura.estado).toBe("pagada");
    expect(resultado.pagos).toEqual([{ metodo: "efectivo", monto: "236.00", monto_recibido: "236.00" }]);
  });

  it("sin turno no guarda nada y explica el bloqueo", async () => {
    const { llamadas, encolar } = crearEncolarMock();
    const resultado = await ejecutarCobroPOS({ ...entradaBase(), turno: null, encolar });

    expect(resultado).toEqual({ tipo: "error", mensaje: "Abre un turno antes de registrar una venta." });
    expect(llamadas).toHaveLength(0);
  });

  it("sin numeración válida no guarda nada", async () => {
    const resultado = await ejecutarCobroPOS({ ...entradaBase(), numeraciones: [] });
    expect(resultado).toEqual({ tipo: "error", mensaje: "Selecciona una numeración válida antes de cobrar." });
  });

  it("sin el cliente en caché no guarda nada", async () => {
    const resultado = await ejecutarCobroPOS({ ...entradaBase(), contactos: [] });
    expect(resultado).toEqual({
      tipo: "error",
      mensaje: "El cliente no está disponible en la caché. Selecciona uno cargado antes de cobrar.",
    });
  });

  it("el payload pasa por esquemaVenta: una línea inválida se rechaza antes de encolar", async () => {
    const entrada = entradaBase();
    const { llamadas, encolar } = crearEncolarMock();
    const lineaMala = { ...LINEA, cantidad: "0" };
    const resultado = await ejecutarCobroPOS({
      ...entrada,
      activa: { ...entrada.activa, lineas: [lineaMala] },
      encolar,
    });

    expect(resultado.tipo).toBe("error");
    expect(llamadas).toHaveLength(0);
  });

  it("un fallo del almacenamiento local se reporta como error y no como venta guardada", async () => {
    const resultado = await ejecutarCobroPOS({
      ...entradaBase(),
      encolar: async () => {
        throw new Error("IndexedDB lleno");
      },
    });
    expect(resultado).toEqual({ tipo: "error", mensaje: "IndexedDB lleno" });
  });

  it("crédito sin conexión se bloquea explicando la verificación de crédito", async () => {
    const entrada = entradaBase();
    const resultado = await ejecutarCobroPOS({
      ...entrada,
      pagos: [],
      enLinea: false,
      estadoConexion: "offline",
    });

    expect(resultado).toEqual({
      tipo: "error",
      mensaje: "Conéctate para verificar el crédito del cliente antes de vender a crédito.",
    });
  });

  it("cotización sin conexión se bloquea para no facturarla dos veces", async () => {
    const entrada = entradaBase();
    const resultado = await ejecutarCobroPOS({
      ...entrada,
      activa: { ...entrada.activa, cotizacion: { id: IDS.cotizacion } },
      enLinea: false,
    });

    expect(resultado).toEqual({
      tipo: "error",
      mensaje: "Conéctate para convertir una cotización y evitar facturarla dos veces.",
    });
  });

  it("crédito con conexión va al servidor y no encola localmente", async () => {
    const entrada = entradaBase();
    const { llamadas, encolar } = crearEncolarMock();
    const ventaServidor = ventaServidorFixture();
    const completarVenta = vi.fn(async () => ({ ok: true as const, data: ventaServidor }));

    const resultado = await ejecutarCobroPOS({ ...entrada, pagos: [], encolar, completarVenta });

    expect(completarVenta).toHaveBeenCalledTimes(1);
    expect(llamadas).toHaveLength(0);
    expect(resultado.tipo).toBe("guardada");
    expect(resultado.tipo === "guardada" && resultado.origen).toBe("servidor");
  });

  it("cotización con conexión envía cotizacion_id en vez de líneas", async () => {
    const entrada = entradaBase();
    const ventaServidor = ventaServidorFixture();
    let capturada: unknown;
    const completarVenta = async (entradaVenta: unknown) => {
      capturada = entradaVenta;
      return { ok: true as const, data: ventaServidor };
    };

    await ejecutarCobroPOS({
      ...entrada,
      activa: { ...entrada.activa, cotizacion: { id: IDS.cotizacion } },
      completarVenta,
    });

    const payload = capturada as Record<string, unknown>;
    expect(payload.cotizacion_id).toBe(IDS.cotizacion);
    expect(payload.lineas).toBeUndefined();
    expect(payload.vendedor_id).toBeNull();
  });

  it("rechazo del servidor es pendiente con el motivo", async () => {
    const resultado = await ejecutarCobroPOS({
      ...entradaBase(),
      pagos: [],
      completarVenta: async () => ({ ok: false as const, error: "el cliente excede su límite de crédito" }),
    });

    expect(resultado).toEqual({ tipo: "pendiente", mensaje: "el cliente excede su límite de crédito" });
  });

  it("respuesta irreconocible tras posible commit es resultado incierto (perdido)", async () => {
    const resultado = await ejecutarCobroPOS({
      ...entradaBase(),
      pagos: [],
      completarVenta: async () => ({
        ok: false as const,
        error: "La respuesta de la venta no tiene el formato esperado.",
      }),
    });

    expect(resultado).toEqual({ tipo: "perdido" });
  });

  it("timeout o caída de red en el envío remoto es resultado incierto (perdido)", async () => {
    const resultado = await ejecutarCobroPOS({
      ...entradaBase(),
      pagos: [],
      completarVenta: async () => {
        throw new Error("fetch failed");
      },
    });

    expect(resultado).toEqual({ tipo: "perdido" });
  });

  it("F9 exacto: la misma trayectoria valida y guarda local con el pago exacto", async () => {
    const entrada = entradaBase();
    const { llamadas, encolar } = crearEncolarMock();

    const resultado = await ejecutarCobroPOS({
      ...entrada,
      pagos: pagosEfectivoExactoPOS(TOTALES.total),
      encolar,
    });

    expect(resultado.tipo).toBe("guardada");
    expect(llamadas).toHaveLength(1);
    const llamada = llamadas[0];
    if (!llamada) throw new Error("encolar no fue llamado");
    expect(esPagoEfectivoExactoPOS(llamada.payload.pagos as PagoPOSArmado[], TOTALES.total)).toBe(true);
  });
});
