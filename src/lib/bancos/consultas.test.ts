import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

const { cargarLineasCuenta, getDatosBancos, getDetalleCuentaBanco, getIngresosGastosMensual, referenciaDocumento } =
  await import("./consultas");
const { calcularMovimientosBanco } = await import("./movimientos");

type Fila = Record<string, unknown>;

interface Filtro {
  operacion: "gte" | "neq" | "in" | "eq";
  columna: string;
  valor: unknown;
}

interface Consulta {
  tabla: string;
  columnas: string | null;
  filtros: Filtro[];
  orden: string[];
  desde: number | null;
  hasta: number | null;
  individual: boolean;
}

interface RespuestaRpc {
  data: unknown;
  error: { message: string } | null;
}

function clienteFalso(filas: Record<string, Fila[]>, consultas: Consulta[], errores: Record<string, string> = {}) {
  const rpc = vi.fn((nombre: string, _args: Record<string, unknown>): Promise<RespuestaRpc> => {
    return Promise.resolve({ data: null, error: { message: `RPC no configurada: ${nombre}` } });
  });

  return {
    rpc,
    from(tabla: string) {
      const consulta: Consulta = {
        tabla,
        columnas: null,
        filtros: [],
        orden: [],
        desde: null,
        hasta: null,
        individual: false,
      };
      consultas.push(consulta);

      const consultaFalsa = {
        select(columnas: string) {
          consulta.columnas = columnas;
          return consultaFalsa;
        },
        gte(columna: string, valor: unknown) {
          consulta.filtros.push({ operacion: "gte", columna, valor });
          return consultaFalsa;
        },
        neq(columna: string, valor: unknown) {
          consulta.filtros.push({ operacion: "neq", columna, valor });
          return consultaFalsa;
        },
        eq(columna: string, valor: unknown) {
          consulta.filtros.push({ operacion: "eq", columna, valor });
          return consultaFalsa;
        },
        in(columna: string, valor: unknown) {
          consulta.filtros.push({ operacion: "in", columna, valor });
          return consultaFalsa;
        },
        order(columna: string) {
          consulta.orden.push(columna);
          return consultaFalsa;
        },
        range(desde: number, hasta: number) {
          consulta.desde = desde;
          consulta.hasta = hasta;
          return consultaFalsa;
        },
        maybeSingle() {
          consulta.individual = true;
          return consultaFalsa;
        },
        returns() {
          const mensaje = errores[tabla];
          if (mensaje) return Promise.resolve({ data: null, error: { message: mensaje } });
          const todas = (filas[tabla] ?? []).filter((fila) =>
            consulta.filtros.every((item) => {
              if (item.operacion === "eq") return fila[item.columna] === item.valor;
              if (item.operacion === "in") return Array.isArray(item.valor) && item.valor.includes(fila[item.columna]);
              return true;
            }),
          );
          const desde = consulta.desde ?? 0;
          const hasta = consulta.hasta ?? todas.length - 1;
          const resultado = todas.slice(desde, hasta + 1);
          if (consulta.individual) return Promise.resolve({ data: resultado[0] ?? null, error: null });
          return Promise.resolve({ data: resultado, error: null });
        },
      };

      return consultaFalsa;
    },
  };
}

const CUENTA_BANCO: Fila = {
  id: "cuenta-banco",
  codigo: "1101",
  nombre: "Banco",
  activa: true,
  acepta_movimientos: true,
  es_caja_banco: true,
  tipo_banco: "banco",
  numero_cuenta: null,
  descripcion: null,
};

const CUENTA_INACTIVA: Fila = {
  ...CUENTA_BANCO,
  id: "cuenta-inactiva",
  codigo: "1199",
  nombre: "Caja histórica",
  activa: false,
};

const CUENTA_UUID = "11111111-1111-4111-8111-111111111111";
const ASIENTO_UUID = "22222222-2222-4222-8222-222222222222";
const LINEA_UUID = "33333333-3333-4333-8333-333333333333";
const LINEA_CONTRA_UUID = "44444444-4444-4444-8444-444444444444";
const CONTACTO_UUID = "55555555-5555-4555-8555-555555555555";
const PAGO_UUID = "66666666-6666-4666-8666-666666666666";

function cuentaDetalleFalsa(): Fila {
  return {
    id: CUENTA_UUID,
    codigo: "1102",
    nombre: "Banco Popular",
    tipo_banco: "banco",
    numero_cuenta: "123456789",
    descripcion: null,
    es_caja_banco: true,
    tipo: "activo",
    naturaleza: "debito",
    padre_id: null,
    acepta_movimientos: true,
    activa: true,
  };
}

function movimientoRpcFalso(cambios: Fila = {}): Fila {
  return {
    linea_id: LINEA_UUID,
    asiento_id: ASIENTO_UUID,
    asiento_numero: 41,
    fecha: "2026-11-20",
    descripcion: null,
    asiento_descripcion: "Pago Alegra #41: PAGO DE FLETE FERRETERIA MEDINA",
    origen_tipo: "pago_proveedor",
    origen_id: PAGO_UUID,
    contacto_id: CONTACTO_UUID,
    debito: 0,
    credito: 100,
    saldo_posterior: 900,
    total_filas: 23,
    total_entradas: 1000,
    total_salidas: 500,
    tiene_movimientos: true,
    saldo_actual: 950,
    saldo_corte: 900,
    numeracion_ingreso: null,
    numeracion_egreso: null,
    ...cambios,
  };
}

function tablasEnriquecimiento(): Record<string, Fila[]> {
  const contacto = { id: CONTACTO_UUID, nombre: "FEMERI SRL", rnc_cedula: "131999999" };
  return {
    cuentas: [cuentaDetalleFalsa()],
    contactos: [contacto],
    asiento_lineas: [
      {
        id: LINEA_UUID,
        asiento_id: ASIENTO_UUID,
        cuenta_id: CUENTA_UUID,
        contacto_id: CONTACTO_UUID,
        descripcion: null,
        debito: 0,
        credito: 100,
        cuentas: { id: CUENTA_UUID, codigo: "1102", nombre: "Banco Popular" },
        contactos: contacto,
      },
      {
        id: LINEA_CONTRA_UUID,
        asiento_id: ASIENTO_UUID,
        cuenta_id: "cuenta-flete",
        contacto_id: CONTACTO_UUID,
        descripcion: null,
        debito: 100,
        credito: 0,
        cuentas: { id: "cuenta-flete", codigo: "6108", nombre: "FLETE Y TRANSPORTE" },
        contactos: contacto,
      },
    ],
    pagos_proveedor: [
      {
        id: PAGO_UUID,
        numero: 7,
        estado: "activo",
        notas: null,
        contactos: contacto,
        facturas_proveedor: null,
        pago_proveedor_aplicaciones: [{ facturas_proveedor: { numero: 8, ncf: "B0100000050" } }],
      },
    ],
    conciliacion_movimientos: [{ asiento_linea_id: LINEA_UUID, conciliacion_id: "conciliacion-1" }],
  };
}

function filtro(consulta: Consulta | undefined, operacion: Filtro["operacion"], columna: string): unknown {
  return consulta?.filtros.find((item) => item.operacion === operacion && item.columna === columna)?.valor;
}

function tabla(consultas: Consulta[], nombre: string): Consulta[] {
  return consultas.filter((consulta) => consulta.tabla === nombre);
}

function cuerpoDeExportacion(nombre: string): string {
  const codigo = readFileSync(join(process.cwd(), "src/lib/bancos/consultas.ts"), "utf8");
  const inicio = codigo.indexOf(`export async function ${nombre}`);
  if (inicio === -1) throw new Error(`No existe ${nombre} en src/lib/bancos/consultas.ts`);
  const siguiente = codigo.indexOf("\nexport ", inicio + 1);
  return siguiente === -1 ? codigo.slice(inicio) : codigo.slice(inicio, siguiente);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  // El 19 de noviembre en RD: la ventana de la gráfica es junio–noviembre 2026.
  vi.setSystemTime(new Date("2026-11-19T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getDatosBancos", () => {
  test("descarta de la lista una cuenta inactiva aunque una RPC vieja la devuelva", async () => {
    const consultas: Consulta[] = [];
    const falso = clienteFalso({ cuentas: [CUENTA_BANCO, CUENTA_INACTIVA], conciliaciones: [] }, consultas);
    falso.rpc.mockResolvedValue({
      data: [
        { cuenta_id: "cuenta-banco", codigo: "1101", nombre: "Banco", saldo: 100 },
        { cuenta_id: "cuenta-inactiva", codigo: "1199", nombre: "Caja histórica", saldo: 50 },
      ],
      error: null,
    });
    mocks.createClient.mockResolvedValue(falso);

    const datos = await getDatosBancos();

    expect(datos.cuentas.map((cuenta) => cuenta.id)).toEqual(["cuenta-banco"]);
  });
});

describe("getIngresosGastosMensual", () => {
  test("usa la RPC mensual y conserva los 6 meses cronológicos en centavos", async () => {
    const consultas: Consulta[] = [];
    const falso = clienteFalso({}, consultas);
    falso.rpc.mockResolvedValue({
      data: [
        { clave: "2026-06", ingresos: 100, gastos: 0 },
        { clave: "2026-09", ingresos: "250.25", gastos: "80.50" },
        { clave: "2026-11", ingresos: 1500.5, gastos: 200.25 },
      ],
      error: null,
    });
    mocks.createClient.mockResolvedValue(falso);

    const puntos = await getIngresosGastosMensual();

    expect(falso.rpc).toHaveBeenCalledWith("bancos_ingresos_gastos_mensual", {
      p_meses: 6,
      p_hasta: "2026-11-19",
    });
    expect(consultas).toHaveLength(0);
    expect(puntos.map((punto) => punto.clave)).toEqual([
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(puntos[0]?.mes).toBe("Junio");
    expect(puntos[5]?.mes).toBe("Noviembre");
    const porClave = new Map(puntos.map((punto) => [punto.clave, punto]));
    expect(porClave.get("2026-06")).toMatchObject({ ingresosCentavos: 10_000, gastosCentavos: 0 });
    expect(porClave.get("2026-07")).toMatchObject({ ingresosCentavos: 0, gastosCentavos: 0 });
    expect(porClave.get("2026-09")).toMatchObject({ ingresosCentavos: 25_025, gastosCentavos: 8_050 });
    expect(porClave.get("2026-11")).toMatchObject({ ingresosCentavos: 150_050, gastosCentavos: 20_025 });
  });

  test("propaga el error de la RPC mensual", async () => {
    const falso = clienteFalso({}, []);
    falso.rpc.mockResolvedValue({ data: null, error: { message: "function does not exist" } });
    mocks.createClient.mockResolvedValue(falso);

    await expect(getIngresosGastosMensual()).rejects.toThrow("function does not exist");
  });
});

describe("getDetalleCuentaBanco", () => {
  test("pide limit/offset a la RPC y enriquece solo los asientos visibles", async () => {
    const consultas: Consulta[] = [];
    const falso = clienteFalso(tablasEnriquecimiento(), consultas);
    falso.rpc.mockResolvedValue({ data: [movimientoRpcFalso()], error: null });
    mocks.createClient.mockResolvedValue(falso);

    const detalle = await getDetalleCuentaBanco(CUENTA_UUID, {
      desde: "2026-11-01",
      hasta: "2026-11-30",
      pagina: 2,
      tamano: 20,
    });

    expect(falso.rpc).toHaveBeenCalledTimes(1);
    expect(falso.rpc).toHaveBeenCalledWith("bancos_movimientos_pagina", {
      p_cuenta_id: CUENTA_UUID,
      p_desde: "2026-11-01",
      p_hasta: "2026-11-30",
      p_limit: 20,
      p_offset: 20,
    });
    expect(detalle).toMatchObject({
      saldoActualCentavos: 95_000,
      saldoCorteCentavos: 90_000,
      saldoCentavos: 90_000,
      totalEntradasCentavos: 100_000,
      totalSalidasCentavos: 50_000,
      tieneMovimientos: true,
      totalFilas: 23,
      pagina: 2,
      tamano: 20,
    });

    const movimiento = detalle?.movimientos[0];
    expect(detalle?.movimientos).toHaveLength(1);
    expect(movimiento).toMatchObject({
      id: LINEA_UUID,
      asientoId: ASIENTO_UUID,
      entradaCentavos: 0,
      salidaCentavos: 10_000,
      saldoCentavos: 90_000,
      conciliado: true,
      cuentaContableResumen: "Facturas de proveedor: B0100000050",
    });
    expect(movimiento?.tercero).toMatchObject({ nombre: "FEMERI SRL", rncCedula: "131999999" });
    expect(movimiento?.documento.referencias).toEqual(["B0100000050"]);

    const lineas = tabla(consultas, "asiento_lineas");
    expect(lineas).toHaveLength(1);
    expect(filtro(lineas[0], "in", "asiento_id")).toEqual([ASIENTO_UUID]);
    expect(filtro(lineas[0], "eq", "cuenta_id")).toBeUndefined();
    expect(tabla(consultas, "conciliaciones")).toHaveLength(0);
    const conciliados = tabla(consultas, "conciliacion_movimientos");
    expect(conciliados).toHaveLength(1);
    expect(filtro(conciliados[0], "in", "asiento_linea_id")).toEqual([LINEA_UUID]);
    const pagos = tabla(consultas, "pagos_proveedor");
    expect(pagos).toHaveLength(1);
    expect(filtro(pagos[0], "in", "id")).toEqual([PAGO_UUID]);
  });

  test("corrige una página fuera de rango con una segunda consulta acotada", async () => {
    const consultas: Consulta[] = [];
    const falso = clienteFalso(tablasEnriquecimiento(), consultas);
    falso.rpc.mockImplementation((nombre, args) => {
      if (nombre !== "bancos_movimientos_pagina") {
        return Promise.resolve({ data: null, error: { message: `RPC inesperada: ${nombre}` } });
      }
      if (args.p_offset === 4) return Promise.resolve({ data: [], error: null });
      if (args.p_limit === 1 && args.p_offset === 0) {
        return Promise.resolve({ data: [movimientoRpcFalso({ total_filas: 3 })], error: null });
      }
      if (args.p_offset === 2) return Promise.resolve({ data: [movimientoRpcFalso({ total_filas: 3 })], error: null });
      return Promise.resolve({ data: [], error: null });
    });
    mocks.createClient.mockResolvedValue(falso);

    const detalle = await getDetalleCuentaBanco(CUENTA_UUID, { pagina: 3, tamano: 2 });

    expect(falso.rpc).toHaveBeenCalledTimes(3);
    expect(falso.rpc.mock.calls.map((llamada) => llamada[1])).toEqual([
      { p_cuenta_id: CUENTA_UUID, p_desde: undefined, p_hasta: undefined, p_limit: 2, p_offset: 4 },
      { p_cuenta_id: CUENTA_UUID, p_desde: undefined, p_hasta: undefined, p_limit: 1, p_offset: 0 },
      { p_cuenta_id: CUENTA_UUID, p_desde: undefined, p_hasta: undefined, p_limit: 2, p_offset: 2 },
    ]);
    expect(detalle?.pagina).toBe(2);
    expect(detalle?.totalFilas).toBe(3);
    expect(detalle?.movimientos).toHaveLength(1);
  });

  test("con filtro vacío conserva saldo y existencia histórica sin fabricar movimientos", async () => {
    const falso = clienteFalso({ cuentas: [cuentaDetalleFalsa()] }, []);
    falso.rpc.mockImplementation((nombre, args) => {
      if (nombre !== "bancos_movimientos_pagina") {
        return Promise.resolve({ data: null, error: { message: `RPC inesperada: ${nombre}` } });
      }
      if (args.p_desde === "2026-12-01") return Promise.resolve({ data: [], error: null });
      if (args.p_desde === undefined && args.p_hasta === "2026-12-31") {
        return Promise.resolve({ data: [movimientoRpcFalso()], error: null });
      }
      return Promise.resolve({ data: [], error: null });
    });
    mocks.createClient.mockResolvedValue(falso);

    const detalle = await getDetalleCuentaBanco(CUENTA_UUID, {
      desde: "2026-12-01",
      hasta: "2026-12-31",
      pagina: 1,
      tamano: 10,
    });

    expect(detalle?.movimientos).toEqual([]);
    expect(detalle?.totalFilas).toBe(0);
    expect(detalle?.totalEntradasCentavos).toBe(0);
    expect(detalle?.totalSalidasCentavos).toBe(0);
    expect(detalle?.tieneMovimientos).toBe(true);
    expect(detalle?.saldoActualCentavos).toBe(95_000);
    expect(detalle?.saldoCorteCentavos).toBe(90_000);
    expect(falso.rpc).toHaveBeenCalledTimes(2);
    expect(falso.rpc.mock.calls.map((llamada) => llamada[1])).toEqual([
      {
        p_cuenta_id: CUENTA_UUID,
        p_desde: "2026-12-01",
        p_hasta: "2026-12-31",
        p_limit: 10,
        p_offset: 0,
      },
      {
        p_cuenta_id: CUENTA_UUID,
        p_desde: undefined,
        p_hasta: "2026-12-31",
        p_limit: 1,
        p_offset: 0,
      },
    ]);
  });

  test("propaga el error de la RPC de movimientos y no enriquece", async () => {
    const consultas: Consulta[] = [];
    const falso = clienteFalso({ cuentas: [cuentaDetalleFalsa()] }, consultas);
    falso.rpc.mockResolvedValue({ data: null, error: { message: "rpc boom" } });
    mocks.createClient.mockResolvedValue(falso);

    await expect(getDetalleCuentaBanco(CUENTA_UUID, { pagina: 1, tamano: 10 })).rejects.toThrow("rpc boom");
    expect(tabla(consultas, "asiento_lineas")).toHaveLength(0);
  });

  test("devuelve null para un id inválido sin llamar la base", async () => {
    const falso = clienteFalso({}, []);
    mocks.createClient.mockResolvedValue(falso);

    await expect(getDetalleCuentaBanco("no-es-uuid", { pagina: 1 })).resolves.toBeNull();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});

describe("enriquecimiento de movimientos bancarios", () => {
  test("la referencia documental prefiere NCF y cae al número con #", () => {
    expect(referenciaDocumento("B0100000001", 15)).toBe("B0100000001");
    expect(referenciaDocumento(null, 15)).toBe("#15");
    expect(referenciaDocumento(null, null)).toBeNull();
  });

  test("cargarLineasCuenta conserva el enriquecimiento completo para conciliaciones", async () => {
    const asiento = {
      id: "asiento-1",
      numero: 41,
      fecha: "2026-11-20",
      descripcion: "Pago Alegra #41: PAGO DE FLETE FERRETERIA MEDINA",
      origen_tipo: "pago_proveedor",
      origen_id: "pago-1",
    };
    const filas = {
      asientos: [asiento],
      cuentas: [{ id: "cuenta-banco", codigo: "1102", nombre: "Banco Popular" }],
      asiento_lineas: [
        {
          id: "linea-banco",
          asiento_id: "asiento-1",
          cuenta_id: "cuenta-banco",
          contacto_id: null,
          descripcion: null,
          debito: 0,
          credito: 100,
          asientos: asiento,
          contactos: null,
          cuentas: { id: "cuenta-banco", codigo: "1102", nombre: "Banco Popular" },
        },
        {
          id: "linea-flete",
          asiento_id: "asiento-1",
          cuenta_id: "cuenta-flete",
          contacto_id: "contacto-1",
          descripcion: null,
          debito: 100,
          credito: 0,
          asientos: asiento,
          contactos: { id: "contacto-1", nombre: "FEMERI SRL", rnc_cedula: "131999999" },
          cuentas: { id: "cuenta-flete", codigo: "6108", nombre: "FLETE Y TRANSPORTE" },
        },
      ],
      pagos_proveedor: [
        {
          id: "pago-1",
          numero: 7,
          estado: "activo",
          notas: null,
          contactos: { id: "contacto-1", nombre: "FEMERI SRL", rnc_cedula: "131999999" },
          facturas_proveedor: null,
          pago_proveedor_aplicaciones: [{ facturas_proveedor: { numero: 8, ncf: "B0100000050" } }],
        },
      ],
      conciliaciones: [{ id: "conciliacion-1", cuenta_id: "cuenta-banco" }],
      conciliacion_movimientos: [{ asiento_linea_id: "linea-banco", conciliacion_id: "conciliacion-1" }],
    };
    const falso = clienteFalso(filas, []);
    type ClienteConsultas = Parameters<typeof cargarLineasCuenta>[0];

    const lineas = await cargarLineasCuenta(falso as unknown as ClienteConsultas, "cuenta-banco");
    const movimiento = calcularMovimientosBanco(lineas).movimientos[0];

    expect(lineas).toHaveLength(1);
    expect(lineas[0]?.contrapartidas).toHaveLength(1);
    expect(lineas[0]?.conciliado).toBe(true);
    expect(lineas[0]?.documento.referencias).toEqual(["B0100000050"]);
    expect(movimiento?.tercero?.nombre).toBe("FEMERI SRL");
    expect(movimiento?.tercero?.rncCedula).toBe("131999999");
    expect(movimiento?.conciliado).toBe(true);
    expect(movimiento?.cuentaContableResumen).toBe("Facturas de proveedor: B0100000050");
  });
});

describe("candados de lectura precalculada de bancos", () => {
  test("getIngresosGastosMensual usa la RPC y no vuelve a descargar asientos o líneas", () => {
    const cuerpo = cuerpoDeExportacion("getIngresosGastosMensual");

    expect(cuerpo).toContain('cliente.rpc("bancos_ingresos_gastos_mensual"');
    expect(cuerpo).not.toMatch(/paginarConsulta|consultarEnLotes/);
    expect(cuerpo).not.toMatch(/\.from\("asientos"\)|\.from\("asiento_lineas"\)/);
    expect(cuerpo).not.toContain("getCuentas");
  });

  test("getDetalleCuentaBanco usa la RPC paginada y no vuelve al histórico completo", () => {
    const codigo = readFileSync(join(process.cwd(), "src/lib/bancos/consultas.ts"), "utf8");
    const inicio = codigo.indexOf("async function consultarMovimientosRpc");
    const fin = codigo.indexOf("export function normalizarFecha", inicio);
    const segmento = inicio === -1 || fin === -1 ? "" : codigo.slice(inicio, fin);
    const cuerpo = cuerpoDeExportacion("getDetalleCuentaBanco");

    expect(segmento).toContain('cliente.rpc("bancos_movimientos_pagina"');
    expect(segmento).toContain("p_limit: limite");
    expect(segmento).toContain("p_offset: desplazamiento");
    expect(segmento).not.toMatch(/paginarConsulta|consultarEnLotes\(/);
    expect(cuerpo).not.toMatch(/paginarConsulta|consultarEnLotes|cargarLineasCuenta|obtenerSaldosCajaBanco/);
  });
});
