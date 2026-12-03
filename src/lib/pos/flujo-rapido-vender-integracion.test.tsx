// @vitest-environment jsdom

import { act } from "react";

import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ProductoPOS, ProductoPOSCodigo } from "@/lib/pos/tipos";
import { PLANTILLA_TICKET_DEFECTO } from "@/lib/pos/tipos";

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), refresh: vi.fn() },
  buscarCatalogoPOS: vi.fn(),
  buscarCodigoPOS: vi.fn(),
  alternarFavoritoProductoPOS: vi.fn(),
  completarVenta: vi.fn(),
  crearCotizacionPOS: vi.fn(),
  obtenerContactosClientesPOS: vi.fn(),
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
          descripcion: "PRODUCTO INICIAL",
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
    encolar: vi.fn(async () => ({})),
    reintentarOperacion: vi.fn(async () => undefined),
    descartarOperacion: vi.fn(async () => undefined),
    comprobarCierre: vi.fn(async () => ({ puedeCerrar: true, bloqueos: [], advertencias: [] })),
    conCierreSeguro: vi.fn(async (accion: () => Promise<unknown>) => accion()),
  },
}));

vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));

vi.mock("@/app/(pos)/pos/_components/acciones-pos", () => ({
  buscarCatalogoPOS: mocks.buscarCatalogoPOS,
  buscarCodigoPOS: mocks.buscarCodigoPOS,
  alternarFavoritoProductoPOS: mocks.alternarFavoritoProductoPOS,
}));

vi.mock("@/lib/pos/acciones", () => ({
  completarVenta: mocks.completarVenta,
  crearCotizacionPOS: mocks.crearCotizacionPOS,
  obtenerContactosClientesPOS: mocks.obtenerContactosClientesPOS,
}));

vi.mock("@/components/ui/toast", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/toast")>();
  return { ...actual, toast: { add: mocks.toastAdd } };
});

vi.mock("@/lib/pos/almacen-offline", () => ({
  leerOffline: vi.fn(async () => undefined),
  guardarOffline: vi.fn(async () => undefined),
  borrarOffline: vi.fn(async () => undefined),
  existeClaveOfflinePorPrefijo: vi.fn(async () => false),
  conBloqueoOffline: vi.fn(async (_ambito: string, accion: () => Promise<unknown>) => accion()),
  almacenColaOffline: {
    listar: vi.fn(async () => []),
    guardar: vi.fn(async () => undefined),
    eliminar: vi.fn(async () => undefined),
  },
}));

vi.mock("@/app/(pos)/pos/_components/carrito-pos-provider", () => ({
  useCarritoPOS: () => mocks.carrito,
}));

vi.mock("@/app/(pos)/pos/_components/offline-pos-provider", () => ({
  useOfflinePOS: () => mocks.offline,
}));

vi.mock("@/app/(pos)/pos/_components/vender/checkout-pos", () => ({
  CheckoutPos: ({ abierto }: { abierto: boolean }) =>
    abierto ? <div data-testid="checkout-pos-abierto">Pagar factura</div> : null,
}));

vi.mock("@/app/(pos)/pos/_components/vender/panel-factura", () => ({
  PanelFactura: ({ onCargarCotizacion }: { onCargarCotizacion: () => void }) => (
    <button type="button" onClick={onCargarCotizacion}>
      Cargar cotización
    </button>
  ),
}));

vi.mock("@/app/(pos)/pos/_components/vender/dialogo-cargar-cotizacion", () => ({
  DialogoCargarCotizacion: ({ abierto }: { abierto: boolean }) =>
    abierto ? <div data-testid="dialogo-cargar-cotizacion-abierto">Cargar cotización</div> : null,
}));

vi.mock("@/app/(pos)/pos/_components/vender/barra-inferior-pos", () => ({ BarraInferiorPos: () => null }));
vi.mock("@/app/(pos)/pos/_components/turnos/dialogo-abrir-turno", () => ({ DialogoAbrirTurno: () => null }));

const { VenderPos } = await import("@/app/(pos)/pos/_components/vender/vender-pos");

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const IDS = {
  terminal: "11111111-1111-4111-8111-111111111111",
  turno: "55555555-5555-4555-8555-555555555555",
  cliente: "33333333-3333-4333-8333-333333333333",
  numeracion: "44444444-4444-4444-8444-444444444444",
  caja: "77777777-7777-4777-8777-777777777777",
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

const PRODUCTO_CODIGO: ProductoPOSCodigo = {
  producto_id: "99999999-9999-4999-8999-999999999999",
  nombre: "TECHO ZINC CAL 26",
  referencia: "TZ-26",
  marca: null,
  tipo: "producto",
  unidad_id: null,
  unidad_nombre: "Unidad",
  factor_base: "1",
  precio: "350.00",
  itbis_tasa: "18",
  stock: "10",
  disponible: "10",
  imagen_path: null,
  favorito_pos: false,
  codigo: "7501000100",
};

const PRODUCTO_CATALOGO: ProductoPOS = {
  producto_id: PRODUCTO_CODIGO.producto_id,
  nombre: PRODUCTO_CODIGO.nombre,
  referencia: PRODUCTO_CODIGO.referencia,
  marca: PRODUCTO_CODIGO.marca,
  tipo: PRODUCTO_CODIGO.tipo,
  categoria_id: null,
  favorito_pos: PRODUCTO_CODIGO.favorito_pos,
  imagen_path: PRODUCTO_CODIGO.imagen_path,
  unidad_medida: PRODUCTO_CODIGO.unidad_nombre,
  precio: PRODUCTO_CODIGO.precio,
  itbis_tasa: PRODUCTO_CODIGO.itbis_tasa,
  stock: PRODUCTO_CODIGO.stock,
  disponible: PRODUCTO_CODIGO.disponible,
  unidades: [],
};

const raices: { root: Root; contenedor: HTMLDivElement }[] = [];

function diferida<T>() {
  let resolver: ((valor: T) => void) | undefined;
  let rechazar: ((error: unknown) => void) | undefined;
  const promise = new Promise<T>((resolve, reject) => {
    resolver = resolve;
    rechazar = reject;
  });
  return {
    promise,
    resolver: (valor: T) => {
      if (!resolver) throw new Error("la promesa diferida no fue inicializada");
      resolver(valor);
    },
    rechazar: (error: unknown) => {
      if (!rechazar) throw new Error("la promesa diferida no fue inicializada");
      rechazar(error);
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

async function presionarTeclaGlobal(tecla: string) {
  await act(async () => {
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: tecla, bubbles: true, cancelable: true }));
  });
}

function buscador(): HTMLInputElement {
  const input = document.body.querySelector<HTMLInputElement>("input[data-buscador-pos]");
  if (!input) throw new Error("no se renderizó el buscador del POS");
  return input;
}

async function renderizarVender(timeoutBusquedaCodigoMs?: number, productosIniciales: ProductoPOS[] = []) {
  const contenedor = document.createElement("div");
  document.body.appendChild(contenedor);
  const root = createRoot(contenedor);
  await act(async () => {
    root.render(
      <VenderPos
        terminal={{
          id: IDS.terminal,
          nombre: "Caja 1",
          cuenta_efectivo_id: IDS.caja,
          cuenta_tarjeta_debito_id: null,
          cuenta_tarjeta_credito_id: null,
          cuenta_transferencia_id: null,
          contacto_defecto_id: IDS.cliente,
          plantilla_ticket: PLANTILLA_TICKET_DEFECTO,
        }}
        turno={{ id: IDS.turno, numero: 4 }}
        empresa={null}
        productos={productosIniciales}
        categorias={[]}
        impuestos={[]}
        numeraciones={[NUMERACION]}
        listas={[]}
        contactos={[{ id: IDS.cliente, nombre: "CLIENTE PRUEBA", rnc_cedula: null, direccion: null, telefono: null }]}
        consumidorFinalId="22222222-2222-4222-8222-222222222222"
        cuentas={[{ id: IDS.caja, nombre: "Caja general" }]}
        timeoutBusquedaCodigoMs={timeoutBusquedaCodigoMs}
      />,
    );
  });
  raices.push({ root, contenedor });
  await esperarCiclo();
  return contenedor;
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
  mocks.buscarCatalogoPOS.mockResolvedValue({ ok: true, data: [] });
  mocks.obtenerContactosClientesPOS.mockResolvedValue({ ok: true, data: [] });
  mocks.alternarFavoritoProductoPOS.mockResolvedValue({ ok: true, data: undefined });
});

afterEach(async () => {
  vi.useRealTimers();
  for (const { root, contenedor } of raices.splice(0)) {
    await act(async () => root.unmount());
    contenedor.remove();
  }
  document.body.innerHTML = "";
  window.localStorage.clear();
});

describe("foco y atajos del catálogo POS", () => {
  it("el buscador no toma el foco al entrar; F2 enfoca y Escape vacío lo suelta", async () => {
    await renderizarVender();

    const input = buscador();
    expect(document.activeElement, "entrar al POS no debe dejar el cursor como si el cajero fuera a escribir").not.toBe(
      input,
    );

    await presionarTeclaGlobal("F2");
    expect(document.activeElement).toBe(input);

    await act(async () => {
      input.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(document.activeElement, "Escape con el buscador vacío devuelve el POS al modo atajos").not.toBe(input);
  });

  it("el clic en un producto suelta el foco; Enter no abre cobro y la tecla más sí", async () => {
    mocks.buscarCatalogoPOS.mockResolvedValue({ ok: true, data: [PRODUCTO_CATALOGO] });
    await renderizarVender(undefined, [PRODUCTO_CATALOGO]);

    const input = buscador();
    input.focus();
    expect(document.activeElement).toBe(input);

    const botonAgregar = document.body.querySelector<HTMLButtonElement>(
      `button[aria-label="Agregar ${PRODUCTO_CATALOGO.nombre}"]`,
    );
    if (!botonAgregar) throw new Error("no se renderizó la tarjeta del producto de prueba");
    await act(async () => botonAgregar.click());

    expect(mocks.carrito.agregarProducto).toHaveBeenCalledWith(
      expect.objectContaining({ producto_id: PRODUCTO_CATALOGO.producto_id }),
    );
    expect(document.activeElement, "un clic en producto no puede devolver el cursor al buscador").not.toBe(input);

    await presionarEnter(document.body);
    expect(
      document.querySelector("[data-testid='checkout-pos-abierto']"),
      "Enter vacío queda reservado al scanner y nunca abre cobro",
    ).toBeNull();

    await presionarTeclaGlobal("+");
    expect(
      document.querySelector("[data-testid='checkout-pos-abierto']"),
      "la tecla más abre el cobro rápido aunque el buscador no tenga foco",
    ).not.toBeNull();
  });

  it("el scanner dentro del buscador prioriza un código alfanumérico exacto y lo pone en el carrito", async () => {
    await renderizarVender(undefined, [{ ...PRODUCTO_CATALOGO, referencia: "ABC-7501" }]);

    const input = buscador();
    input.focus();
    await escribir(input, "ABC-7501");
    await presionarEnter(input);
    await esperarCiclo();

    expect(mocks.carrito.agregarProducto).toHaveBeenCalledTimes(1);
    expect(mocks.carrito.agregarProducto).toHaveBeenCalledWith(
      expect.objectContaining({ producto_id: PRODUCTO_CATALOGO.producto_id }),
    );
    expect(mocks.buscarCodigoPOS, "la referencia local exacta se resuelve sin consulta remota").not.toHaveBeenCalled();
    expect(document.querySelector("[data-testid='checkout-pos-abierto']")).toBeNull();
    expect(input.value, "el buscador queda listo para la siguiente lectura").toBe("");
  });

  it("F8 abre el cobro manual aunque ningún input tenga foco", async () => {
    await renderizarVender();

    expect(document.activeElement).not.toBe(buscador());
    await presionarTeclaGlobal("F8");

    expect(document.querySelector("[data-testid='checkout-pos-abierto']")).not.toBeNull();
  });

  it("el scanner fuera del buscador agrega el código sin abrir también el checkout", async () => {
    await renderizarVender(undefined, [{ ...PRODUCTO_CATALOGO, referencia: "7501000100" }]);

    for (const tecla of "7501000100") {
      await act(async () => {
        document.body.dispatchEvent(
          new window.KeyboardEvent("keydown", { key: tecla, bubbles: true, cancelable: true }),
        );
      });
    }
    await presionarEnter(document.body);

    expect(mocks.carrito.agregarProducto).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-testid='checkout-pos-abierto']")).toBeNull();
    expect(mocks.buscarCodigoPOS, "la referencia local se resuelve sin consulta remota").not.toHaveBeenCalled();
  });

  it("F9 dispara el cobro rápido aunque ningún input tenga foco", async () => {
    await renderizarVender();

    expect(document.activeElement).not.toBe(buscador());
    await presionarTeclaGlobal("F9");
    await esperarCiclo();

    expect(mocks.offline.encolar).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-testid='checkout-pos-abierto']")).toBeNull();
  });
});

describe("integración del scanner con el flujo rápido del POS", () => {
  it("con búsqueda remota pendiente Enter/F8/F9 no abren cobro y la respuesta tardía tras otro flujo no agrega", async () => {
    const pendiente = diferida<{ ok: true; data: ProductoPOSCodigo }>();
    mocks.buscarCodigoPOS.mockReturnValue(pendiente.promise);
    await renderizarVender();

    const input = buscador();
    await escribir(input, "7501000100");
    await presionarEnter(input);
    expect(mocks.buscarCodigoPOS).toHaveBeenCalledTimes(1);
    expect(input.value).toBe("");

    await presionarTeclaGlobal("+");
    await presionarTeclaGlobal("F8");
    await presionarTeclaGlobal("F9");

    expect(document.querySelector("[data-testid='checkout-pos-abierto']")).toBeNull();
    expect(mocks.offline.encolar, "F9 queda bloqueado mientras el código sigue pendiente").not.toHaveBeenCalled();

    const botonCotizacion = [...document.body.querySelectorAll<HTMLButtonElement>("button")].find(
      (boton) => boton.textContent?.trim() === "Cargar cotización",
    );
    if (!botonCotizacion) throw new Error("no se renderizó el acceso a Cargar cotización");
    await act(async () => botonCotizacion.click());
    expect(document.querySelector("[data-testid='dialogo-cargar-cotizacion-abierto']")).not.toBeNull();

    await act(async () => {
      pendiente.resolver({ ok: true, data: PRODUCTO_CODIGO });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(
      mocks.carrito.agregarProducto,
      "la respuesta tardía queda cancelada cuando el flujo ya cambió a un modal",
    ).not.toHaveBeenCalled();
  });

  it("una respuesta vigente sí agrega el producto escaneado cuando el flujo no cambió", async () => {
    const pendiente = diferida<{ ok: true; data: ProductoPOSCodigo }>();
    mocks.buscarCodigoPOS.mockReturnValue(pendiente.promise);
    await renderizarVender();

    const input = buscador();
    await escribir(input, "7501000100");
    await presionarEnter(input);
    await act(async () => {
      pendiente.resolver({ ok: true, data: PRODUCTO_CODIGO });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mocks.carrito.agregarProducto).toHaveBeenCalledTimes(1);
    expect(mocks.carrito.agregarProducto).toHaveBeenCalledWith(
      expect.objectContaining({ producto_id: PRODUCTO_CODIGO.producto_id, nombre: PRODUCTO_CODIGO.nombre }),
    );
  });

  it("una búsqueda nueva cancela la respuesta anterior y solo aplica el último código", async () => {
    const primera = diferida<{ ok: true; data: ProductoPOSCodigo }>();
    const segunda = diferida<{ ok: true; data: ProductoPOSCodigo }>();
    mocks.buscarCodigoPOS.mockReturnValueOnce(primera.promise).mockReturnValueOnce(segunda.promise);
    await renderizarVender();

    const input = buscador();
    await escribir(input, "7501000100");
    await presionarEnter(input);
    await escribir(input, "7501000200");
    await presionarEnter(input);
    expect(mocks.buscarCodigoPOS).toHaveBeenCalledTimes(2);

    await act(async () => {
      primera.resolver({ ok: true, data: PRODUCTO_CODIGO });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mocks.carrito.agregarProducto, "la primera respuesta ya estaba cancelada").not.toHaveBeenCalled();

    const productoSegundo = {
      ...PRODUCTO_CODIGO,
      producto_id: "88888888-8888-4888-8888-888888888888",
      codigo: "7501000200",
    };
    await act(async () => {
      segunda.resolver({ ok: true, data: productoSegundo });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mocks.carrito.agregarProducto).toHaveBeenCalledTimes(1);
    expect(mocks.carrito.agregarProducto).toHaveBeenCalledWith(
      expect.objectContaining({ producto_id: productoSegundo.producto_id }),
    );
  });

  it("al vencer el timeout libera el POS, avisa al cajero y descarta la respuesta tardía", async () => {
    const pendiente = diferida<{ ok: true; data: ProductoPOSCodigo }>();
    mocks.buscarCodigoPOS.mockReturnValue(pendiente.promise);
    await renderizarVender(20);
    vi.useFakeTimers();

    try {
      const input = buscador();
      await escribir(input, "7501000100");
      await presionarEnter(input);
      expect(mocks.buscarCodigoPOS).toHaveBeenCalledTimes(1);
      expect(document.body.textContent).toContain("Buscando código…");

      await presionarTeclaGlobal("+");
      await presionarTeclaGlobal("F8");
      await presionarTeclaGlobal("F9");
      expect(document.querySelector("[data-testid='checkout-pos-abierto']")).toBeNull();
      expect(mocks.offline.encolar, "mientras la consulta vive el POS no puede cobrar").not.toHaveBeenCalled();

      await act(async () => {
        vi.advanceTimersByTime(25);
        await Promise.resolve();
      });

      expect(document.body.textContent).not.toContain("Buscando código…");
      expect(mocks.toastAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "warning",
          title: "La búsqueda del código tardó demasiado.",
          description: expect.stringContaining("intenta de nuevo"),
        }),
      );

      await act(async () => {
        pendiente.resolver({ ok: true, data: PRODUCTO_CODIGO });
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(
        mocks.carrito.agregarProducto,
        "la respuesta posterior al timeout ya está invalidada",
      ).not.toHaveBeenCalled();

      await presionarTeclaGlobal("+");
      await act(async () => {
        vi.advanceTimersByTime(0);
        await Promise.resolve();
      });
      expect(
        document.querySelector("[data-testid='checkout-pos-abierto']"),
        "después del timeout la tecla más vuelve a poder abrir el cobro",
      ).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("al desmontar con búsqueda pendiente cancela timeout y respuesta sin toast ni efectos tardíos", async () => {
    const pendiente = diferida<{ ok: true; data: ProductoPOSCodigo }>();
    mocks.buscarCodigoPOS.mockReturnValue(pendiente.promise);
    await renderizarVender(20);
    vi.useFakeTimers();

    const erroresConsola: unknown[][] = [];
    const espiaError = vi.spyOn(console, "error").mockImplementation((...args) => {
      erroresConsola.push(args);
    });

    try {
      const input = buscador();
      await escribir(input, "7501000100");
      await presionarEnter(input);
      expect(mocks.buscarCodigoPOS).toHaveBeenCalledTimes(1);
      expect(document.body.textContent).toContain("Buscando código…");

      const montaje = raices.pop();
      if (!montaje) throw new Error("no quedó registrada la raíz del POS de prueba");
      await act(async () => montaje.root.unmount());
      montaje.contenedor.remove();

      expect(document.body.textContent).not.toContain("Buscando código…");
      expect(vi.getTimerCount(), "el timeout de la búsqueda y los timers de la UI quedan limpiados").toBe(0);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(mocks.toastAdd, "el timeout cancelado no puede disparar un toast fuera del POS").not.toHaveBeenCalled();

      await act(async () => {
        pendiente.resolver({ ok: true, data: PRODUCTO_CODIGO });
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(
        mocks.carrito.agregarProducto,
        "la respuesta tardía de la Server Action queda invalidada tras el desmontaje",
      ).not.toHaveBeenCalled();
      expect(erroresConsola, "ningún setState tardío puede emitir warning tras el desmontaje").toEqual([]);
    } finally {
      espiaError.mockRestore();
      vi.useRealTimers();
    }
  });
});
