import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

const {
  ErrorPOS,
  buscarProductoPorCodigo,
  getContactosClientesPOSPorIds,
  getCotizacionesAbiertas,
  getHistorialPOS,
  getPagosPOS,
  getProductosPOS,
  getResumenTurno,
  getTerminal,
  getTerminales,
  getTurnoAbierto,
} = await import("./consultas");

import { aperturaJson, ID_CONTACTO, ID_CUENTA, ID_FACTURA, ID_TERMINAL, ID_TURNO } from "./pruebas/ejemplos";

const ALMACEN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LISTA = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ID_ASIENTO_APERTURA = "99999999-9999-4999-8999-999999999999";

interface RespuestaMock {
  data: unknown;
  error: unknown;
  count?: number;
}

/** Cadena mínima de PostgREST: todos los filtros devuelven el mismo builder. */
function cadena(respuesta: RespuestaMock) {
  const builder: Record<string, unknown> = {};

  for (const metodo of ["select", "order", "range", "eq", "gte", "lte", "in", "or"]) {
    builder[metodo] = vi.fn(() => builder);
  }

  builder.returns = vi.fn().mockResolvedValue(respuesta);
  builder.maybeSingle = vi.fn().mockResolvedValue(respuesta);

  return builder;
}

/** Variante para las consultas que terminan en `.eq()` sin `.returns()`. */
function cadenaPagos(respuesta: RespuestaMock) {
  const builder = cadena(respuesta);
  builder.eq = vi.fn().mockResolvedValue(respuesta);
  return builder;
}

/** Variante para las consultas que terminan en `.in()` sin `.returns()`. */
function cadenaAplicaciones(respuesta: RespuestaMock) {
  const builder = cadena(respuesta);
  builder.in = vi.fn().mockResolvedValue(respuesta);
  return builder;
}

const filaTerminal = {
  id: ID_TERMINAL,
  nombre: "Caja 1",
  almacen_id: ALMACEN,
  cuenta_efectivo_id: ID_CUENTA,
  cuenta_tarjeta_debito_id: null,
  cuenta_tarjeta_credito_id: null,
  cuenta_transferencia_id: null,
  numeracion_defecto_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  lista_precio_defecto_id: LISTA,
  contacto_defecto_id: ID_CONTACTO,
  centro_costo_id: null,
  plantilla_ticket: { ancho_mm: 80 },
  activa: true,
  creado_en: "2026-11-20T10:00:00-04:00",
  actualizado_en: "2026-11-20T10:00:00-04:00",
};

const filaTurno = {
  id: ID_TURNO,
  numero: 4,
  terminal_id: ID_TERMINAL,
  abierto_por: "12121212-1212-4212-8212-121212121212",
  cerrado_por: null,
  abierto_en: "2026-11-20T14:05:00-04:00",
  cerrado_en: null,
  estado: "abierto",
  base_inicial: 0,
  efectivo_esperado: null,
  efectivo_real: null,
  diferencia: null,
  asiento_diferencia_id: null,
  observaciones: null,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getTerminales", () => {
  test("lee todas las terminales incluyendo cuenta_cierre_id y normaliza la plantilla", async () => {
    const consulta = cadena({ data: [{ ...filaTerminal, cuenta_cierre_id: ID_CUENTA }], error: null });
    const from = vi.fn(() => consulta);
    mocks.createClient.mockResolvedValue({ from });

    const terminales = await getTerminales();

    expect(consulta.select).toHaveBeenCalledWith("*");
    expect(terminales).toHaveLength(1);
    expect(terminales[0]?.nombre).toBe("Caja 1");
    expect(terminales[0]?.cuenta_cierre_id).toBe(ID_CUENTA);
    expect(terminales[0]?.plantilla_ticket.ancho_mm).toBe(80);
  });
});

describe("getTerminal", () => {
  test("un id inválido no llega a la base", async () => {
    await expect(getTerminal("no-es-uuid")).resolves.toBeNull();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  test("devuelve la terminal o null", async () => {
    const from = vi
      .fn()
      .mockReturnValueOnce(cadena({ data: filaTerminal, error: null }))
      .mockReturnValueOnce(cadena({ data: null, error: null }));
    mocks.createClient.mockResolvedValue({ from });

    const terminal = await getTerminal(ID_TERMINAL);
    expect(terminal?.lista_precio_defecto_id).toBe(LISTA);

    await expect(getTerminal(ID_TERMINAL)).resolves.toBeNull();
  });
});

describe("getContactosClientesPOSPorIds", () => {
  test("lee solo los ids válidos y activos, sin duplicar la consulta", async () => {
    const consulta = cadena({
      data: [
        {
          id: ID_CONTACTO,
          nombre: "Consumidor Final",
          rnc_cedula: "00000000000",
          direccion: null,
          telefono: null,
          lista_precio_id: null,
        },
      ],
      error: null,
    });
    const from = vi.fn(() => consulta);
    mocks.createClient.mockResolvedValue({ from });

    const contactos = await getContactosClientesPOSPorIds([ID_CONTACTO, ID_CONTACTO, null, "no-es-uuid"]);

    expect(from).toHaveBeenCalledWith("contactos");
    expect(consulta.select).toHaveBeenCalledWith("id, nombre, rnc_cedula, direccion, telefono, lista_precio_id");
    expect(consulta.eq).toHaveBeenCalledWith("activo", true);
    expect(consulta.in).toHaveBeenCalledWith("tipo", ["cliente", "ambos"]);
    expect(consulta.in).toHaveBeenCalledWith("id", [ID_CONTACTO]);
    expect(contactos).toHaveLength(1);
    expect(contactos[0]?.nombre).toBe("Consumidor Final");
  });

  test("sin ids válidos no llega a la base", async () => {
    await expect(getContactosClientesPOSPorIds([null, undefined, "x"])).resolves.toEqual([]);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});

describe("getTurnoAbierto", () => {
  test("devuelve el turno abierto con sus montos como texto", async () => {
    const from = vi.fn(() => cadena({ data: { ...filaTurno, asiento_apertura_id: ID_ASIENTO_APERTURA }, error: null }));
    mocks.createClient.mockResolvedValue({ from });

    const turno = await getTurnoAbierto(ID_TERMINAL);

    expect(turno?.numero).toBe(4);
    expect(turno?.base_inicial).toBe("0");
    expect(turno?.estado).toBe("abierto");
    expect(turno?.asiento_apertura_id).toBe(ID_ASIENTO_APERTURA);
  });

  test("sin turno abierto devuelve null y un id inválido no consulta", async () => {
    const from = vi.fn(() => cadena({ data: null, error: null }));
    mocks.createClient.mockResolvedValue({ from });

    await expect(getTurnoAbierto(ID_TERMINAL)).resolves.toBeNull();
    await expect(getTurnoAbierto("x")).resolves.toBeNull();
    expect(from).toHaveBeenCalledTimes(1);
  });
});

describe("getResumenTurno", () => {
  test("llama pos_resumen_turno y mapea el bloque resumen", async () => {
    const base = aperturaJson();
    const payload = {
      ...base,
      turno: { ...base.turno, asiento_apertura_id: ID_ASIENTO_APERTURA },
      terminal: { ...base.terminal, cuenta_cierre_id: ID_CUENTA, cuenta_cierre_nombre: "Fondo de tesorería" },
      asiento_apertura: {
        id: ID_ASIENTO_APERTURA,
        numero: 41,
        fecha: "2026-11-20",
        descripcion:
          "Transferencias bancarias, desde la cuenta Fondo de tesorería hacia la cuenta Caja general · Apertura de turno 4",
        total: 100,
      },
    };
    const rpc = vi.fn().mockResolvedValue({ data: payload, error: null });
    mocks.createClient.mockResolvedValue({ rpc });

    const vista = await getResumenTurno(ID_TURNO);

    expect(rpc).toHaveBeenCalledWith("pos_resumen_turno", { p_turno_id: ID_TURNO });
    expect(vista?.turno.numero).toBe(4);
    expect(vista?.turno.asiento_apertura_id).toBe(ID_ASIENTO_APERTURA);
    expect(vista?.asiento_apertura?.numero).toBe(41);
    expect(vista?.asiento_apertura?.total).toBe("100");
    expect(vista?.terminal.nombre).toBe("Caja 1");
    expect(vista?.terminal.cuenta_cierre_nombre).toBe("Fondo de tesorería");
    expect(vista?.resumen.efectivo.efectivo_esperado).toBe("306");
    expect(vista?.resumen.movimientos[0]?.vigente).toBe(true);
  });

  test("mantiene compatibilidad con una respuesta anterior sin asiento de apertura", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: aperturaJson(), error: null });
    mocks.createClient.mockResolvedValue({ rpc });

    const vista = await getResumenTurno(ID_TURNO);

    expect(vista?.turno.asiento_apertura_id).toBeNull();
    expect(vista?.asiento_apertura).toBeNull();
  });

  test("conserva el SQLSTATE para detectar POS no instalado", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: null,
      error: { message: "relation public.pos_turnos does not exist", code: "42P01" },
    });
    mocks.createClient.mockResolvedValue({ rpc });

    await expect(getResumenTurno(ID_TURNO)).rejects.toBeInstanceOf(ErrorPOS);
    await expect(getResumenTurno(ID_TURNO)).rejects.toMatchObject({ codigo: "42P01" });
  });
});

describe("getHistorialPOS", () => {
  test("un filtro inválido devuelve una página vacía sin consultar", async () => {
    await expect(getHistorialPOS({ tamano: 7 })).resolves.toMatchObject({
      filas: [],
      resumen: { total: 0, pagina: 1 },
    });
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  test("pagina las facturas y lee los métodos en un segundo lote", async () => {
    const facturas = cadena({
      data: [
        {
          id: ID_FACTURA,
          numero: 15,
          ncf: "B0200000015",
          tipo_comprobante: "02",
          fecha: "2026-11-20",
          creado_en: null,
          contacto_id: ID_CONTACTO,
          turno_id: ID_TURNO,
          estado: "pagada",
          total: 236,
          pagado: 236,
          retenido: 0,
          credito: 0,
          contactos: { nombre: "Consumidor Final" },
          pos_turnos: { numero: 4, pos_terminales: { id: ID_TERMINAL, nombre: "Caja 1" } },
        },
      ],
      error: null,
      count: 1,
    });
    const pagos = cadenaPagos({
      data: [
        { id: "10000000-0000-4000-8000-000000000001", factura_id: ID_FACTURA, metodo: "efectivo", estado: "activo" },
      ],
      error: null,
    });
    const aplicaciones = cadenaAplicaciones({
      data: [],
      error: null,
    });
    const from = vi.fn().mockReturnValueOnce(facturas).mockReturnValueOnce(pagos).mockReturnValueOnce(aplicaciones);
    mocks.createClient.mockResolvedValue({ from });

    const pagina = await getHistorialPOS({ pagina: 1, tamano: 25 });

    expect(pagina.resumen).toMatchObject({ total: 1, pagina: 1, totalPaginas: 1 });
    expect(pagina.filas[0]?.cliente_nombre).toBe("Consumidor Final");
    expect(pagina.filas[0]?.metodos).toEqual(["efectivo"]);
    expect(pagina.filas[0]?.saldo).toBe("0.00");
    expect(facturas.eq).not.toHaveBeenCalledWith("origen", "pos");
    expect(facturas.select).toHaveBeenCalledWith(expect.not.stringContaining("pos_turnos!inner"), { count: "exact" });
  });

  test("incluye métodos de recibos multifactura vía pago_recibido_aplicaciones sin duplicar", async () => {
    const ID_FACTURA_2 = "55555555-5555-4555-8555-555555555556";
    const ID_PAGO = "10000000-0000-4000-8000-000000000099";
    const facturas = cadena({
      data: [
        {
          id: ID_FACTURA,
          numero: 15,
          ncf: "B0200000015",
          tipo_comprobante: "02",
          fecha: "2026-11-20",
          creado_en: null,
          contacto_id: ID_CONTACTO,
          turno_id: null,
          estado: "pagada",
          total: 200,
          pagado: 200,
          retenido: 0,
          credito: 0,
          contactos: { nombre: "Cliente A" },
          pos_turnos: null,
        },
        {
          id: ID_FACTURA_2,
          numero: 16,
          ncf: "B0200000016",
          tipo_comprobante: "02",
          fecha: "2026-11-20",
          creado_en: null,
          contacto_id: ID_CONTACTO,
          turno_id: null,
          estado: "pagada",
          total: 300,
          pagado: 300,
          retenido: 0,
          credito: 0,
          contactos: { nombre: "Cliente A" },
          pos_turnos: null,
        },
      ],
      error: null,
      count: 2,
    });
    const pagos = cadenaPagos({
      data: [{ id: ID_PAGO, factura_id: ID_FACTURA, metodo: "transferencia", estado: "activo" }],
      error: null,
    });
    const aplicaciones = cadenaAplicaciones({
      data: [
        {
          factura_id: ID_FACTURA,
          pago_id: ID_PAGO,
          pagos_recibidos: { id: ID_PAGO, metodo: "transferencia", estado: "activo" },
        },
        {
          factura_id: ID_FACTURA_2,
          pago_id: ID_PAGO,
          pagos_recibidos: { id: ID_PAGO, metodo: "transferencia", estado: "activo" },
        },
      ],
      error: null,
    });
    const from = vi.fn().mockReturnValueOnce(facturas).mockReturnValueOnce(pagos).mockReturnValueOnce(aplicaciones);
    mocks.createClient.mockResolvedValue({ from });

    const pagina = await getHistorialPOS({ pagina: 1, tamano: 25 });

    expect(pagina.filas[0]?.metodos).toEqual(["transferencia"]);
    expect(pagina.filas[1]?.metodos).toEqual(["transferencia"]);
  });

  test("con terminal filtra por el turno embebido sin volver a excluir contabilidad globalmente", async () => {
    const facturas = cadena({ data: [], error: null, count: 0 });
    const from = vi.fn().mockReturnValueOnce(facturas);
    mocks.createClient.mockResolvedValue({ from });

    await getHistorialPOS({ terminal_id: ID_TERMINAL, pagina: 1, tamano: 25 });

    expect(facturas.select).toHaveBeenCalledWith(expect.stringContaining("pos_turnos!inner"), { count: "exact" });
    expect(facturas.eq).toHaveBeenCalledWith("pos_turnos.terminal_id", ID_TERMINAL);
    expect(facturas.eq).not.toHaveBeenCalledWith("origen", "pos");
  });
});

describe("getPagosPOS", () => {
  const filaPago = {
    id: "99999999-9999-4999-8999-999999999999",
    numero: 15,
    turno_id: ID_TURNO,
    tipo: "ingreso",
    motivo: "cobro_factura",
    monto: 236.5,
    cuenta_contrapartida_id: ID_CUENTA,
    contacto_id: ID_CONTACTO,
    factura_id: ID_FACTURA,
    gasto_menor_id: null,
    pago_recibido_id: "88888888-8888-4888-8888-888888888888",
    asiento_id: "77777777-7777-4777-8777-777777777777",
    notas: "  Cobro mostrador  ",
    creado_en: "2026-11-20T15:30:00-04:00",
    creado_por: "12121212-1212-4212-8212-121212121212",
    pos_turnos: { numero: 4 },
    cuentas: { nombre: "Cuentas por cobrar" },
    contactos: { nombre: "Consumidor Final" },
    facturas: { numero: 15, ncf: "B0200000015" },
    pagos_recibidos: { estado: "activo" },
    gastos_menores: null,
  };

  test("una terminal inválida o una búsqueda sin dígitos no llegan a la base", async () => {
    await expect(getPagosPOS({ terminalId: "no-uuid", tipo: "ingreso" })).resolves.toMatchObject({ filas: [] });
    await expect(getPagosPOS({ terminalId: ID_TERMINAL, tipo: "ingreso", q: "abc" })).resolves.toMatchObject({
      filas: [],
      resumen: { total: 0 },
    });
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  test("filtra por terminal, tipo y número de recibo, y marca la vigencia", async () => {
    const consulta = cadena({ data: [filaPago], error: null, count: 1 });
    const from = vi.fn(() => consulta);
    mocks.createClient.mockResolvedValue({ from });

    const pagina = await getPagosPOS({ terminalId: ID_TERMINAL, tipo: "ingreso", q: "15", pagina: 1, tamano: 25 });

    expect(consulta.eq).toHaveBeenCalledWith("pos_turnos.terminal_id", ID_TERMINAL);
    expect(consulta.eq).toHaveBeenCalledWith("tipo", "ingreso");
    expect(consulta.eq).toHaveBeenCalledWith("numero", 15);
    expect(pagina.resumen).toMatchObject({ total: 1, pagina: 1, totalPaginas: 1 });
    expect(pagina.filas[0]).toMatchObject({
      numero: 15,
      turno_numero: 4,
      tipo: "ingreso",
      motivo: "cobro_factura",
      monto: "236.5",
      cuenta_nombre: "Cuentas por cobrar",
      contacto_nombre: "Consumidor Final",
      factura_numero: 15,
      factura_ncf: "B0200000015",
      notas: "Cobro mostrador",
      vigente: true,
    });
  });

  test("un recibo con el pago anulado queda no vigente", async () => {
    const consulta = cadena({
      data: [{ ...filaPago, pagos_recibidos: { estado: "anulado" } }],
      error: null,
      count: 1,
    });
    mocks.createClient.mockResolvedValue({ from: vi.fn(() => consulta) });

    const pagina = await getPagosPOS({ terminalId: ID_TERMINAL, tipo: "ingreso" });

    expect(pagina.filas[0]?.vigente).toBe(false);
  });

  test("los egresos consultan tipo retiro", async () => {
    const consulta = cadena({ data: [], error: null, count: 0 });
    mocks.createClient.mockResolvedValue({ from: vi.fn(() => consulta) });

    await getPagosPOS({ terminalId: ID_TERMINAL, tipo: "retiro" });

    expect(consulta.eq).toHaveBeenCalledWith("tipo", "retiro");
  });
});

describe("getCotizacionesAbiertas", () => {
  test("lee las cotizaciones abiertas por lotes", async () => {
    const from = vi.fn(() =>
      cadena({
        data: [
          {
            id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
            numero: 12,
            contacto_id: ID_CONTACTO,
            fecha: "2026-11-20",
            vencimiento: "2026-12-20",
            total: 236,
            estado: "abierta",
            vendedor_id: null,
            contactos: { nombre: "Consumidor Final" },
          },
        ],
        error: null,
      }),
    );
    mocks.createClient.mockResolvedValue({ from });

    const cotizaciones = await getCotizacionesAbiertas();

    expect(cotizaciones[0]?.numero).toBe(12);
    expect(cotizaciones[0]?.cliente_nombre).toBe("Consumidor Final");
    expect(cotizaciones[0]?.total).toBe("236");
  });
});

describe("getProductosPOS", () => {
  test("resuelve el almacén y la lista de la terminal", async () => {
    const from = vi.fn(() => cadena({ data: filaTerminal, error: null }));
    const rpc = vi.fn().mockResolvedValue({
      data: [
        {
          producto_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
          nombre: "Alambre",
          referencia: null,
          marca: null,
          tipo: "producto",
          categoria_id: null,
          favorito_pos: false,
          imagen_path: null,
          unidad_medida: "Metro",
          precio: 100,
          itbis_tasa: 18,
          stock: 3,
          disponible: 3,
          unidades: [],
        },
        {
          producto_id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
          nombre: "Abrazadera",
          referencia: null,
          marca: null,
          tipo: "producto",
          categoria_id: null,
          favorito_pos: false,
          imagen_path: null,
          unidad_medida: "Unidad",
          precio: 25,
          itbis_tasa: 18,
          stock: 10,
          disponible: 10,
          unidades: [],
        },
      ],
      error: null,
    });
    mocks.createClient.mockResolvedValue({ from, rpc });

    const productos = await getProductosPOS({ terminal_id: ID_TERMINAL, busqueda: "alambre" });

    expect(rpc).toHaveBeenCalledWith("pos_catalogo_productos", {
      p_solo_favoritos: false,
      p_limit: 50,
      p_offset: 0,
      p_almacen_id: ALMACEN,
      p_lista_precio_id: LISTA,
      p_busqueda: "alambre",
    });
    expect(productos.map((producto) => producto.nombre)).toEqual(["Abrazadera", "Alambre"]);
    expect(productos[1]?.precio).toBe("100");
  });

  test("con almacén y lista explícitos no vuelve a leer la terminal", async () => {
    const from = vi.fn(() => cadena({ data: filaTerminal, error: null }));
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    mocks.createClient.mockResolvedValue({ from, rpc });

    await getProductosPOS({ almacen_id: ALMACEN, lista_precio_id: LISTA, limit: 50, offset: 0 });

    expect(from).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("pos_catalogo_productos", {
      p_solo_favoritos: false,
      p_limit: 50,
      p_offset: 0,
      p_almacen_id: ALMACEN,
      p_lista_precio_id: LISTA,
    });
  });

  test("un filtro inválido no llega a la base", async () => {
    await expect(getProductosPOS({ limit: 0 })).resolves.toEqual([]);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});

describe("buscarProductoPorCodigo", () => {
  test("un código vacío no llega a la base", async () => {
    await expect(buscarProductoPorCodigo({ codigo: "  " })).resolves.toBeNull();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  test("devuelve el producto del código con el stock como texto", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [
        {
          producto_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
          nombre: "Cemento gris",
          referencia: null,
          marca: null,
          tipo: "producto",
          unidad_id: null,
          unidad_nombre: null,
          factor_base: 1,
          precio: 450,
          itbis_tasa: 18,
          stock: 10,
          disponible: 10,
          imagen_path: null,
          favorito_pos: false,
          codigo: "7501234567890",
        },
      ],
      error: null,
    });
    mocks.createClient.mockResolvedValue({ rpc });

    const producto = await buscarProductoPorCodigo({ codigo: " 7501234567890 ", almacen_id: ALMACEN });

    expect(rpc).toHaveBeenCalledWith("pos_buscar_por_codigo_barra", {
      p_codigo: "7501234567890",
      p_almacen_id: ALMACEN,
    });
    expect(producto?.stock).toBe("10");
  });
});
