import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

const { cargarLineasCuenta, getDatosBancos, getIngresosGastosMensual, referenciaDocumento } = await import(
  "./consultas"
);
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
}

function clienteFalso(filas: Record<string, Fila[]>, consultas: Consulta[], errores: Record<string, string> = {}) {
  return {
    from(tabla: string) {
      const consulta: Consulta = {
        tabla,
        columnas: null,
        filtros: [],
        orden: [],
        desde: null,
        hasta: null,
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
          return Promise.resolve({ data: todas.slice(desde, hasta + 1), error: null });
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

function filtro(consulta: Consulta | undefined, operacion: Filtro["operacion"], columna: string): unknown {
  return consulta?.filtros.find((item) => item.operacion === operacion && item.columna === columna)?.valor;
}

function tabla(consultas: Consulta[], nombre: string): Consulta[] {
  return consultas.filter((consulta) => consulta.tabla === nombre);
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
    mocks.createClient.mockResolvedValue({
      from: falso.from,
      rpc: vi.fn().mockResolvedValue({
        data: [
          { cuenta_id: "cuenta-banco", codigo: "1101", nombre: "Banco", saldo: 100 },
          { cuenta_id: "cuenta-inactiva", codigo: "1199", nombre: "Caja histórica", saldo: 50 },
        ],
        error: null,
      }),
    });

    const datos = await getDatosBancos();

    expect(datos.cuentas.map((cuenta) => cuenta.id)).toEqual(["cuenta-banco"]);
  });
});

describe("getIngresosGastosMensual", () => {
  test("consulta asientos por fecha antes de sus líneas, sin join asientos!inner", async () => {
    const consultas: Consulta[] = [];
    mocks.createClient.mockResolvedValue(
      clienteFalso(
        {
          cuentas: [CUENTA_BANCO, CUENTA_INACTIVA],
          asientos: [{ id: "asiento-1", fecha: "2026-11-10" }],
          asiento_lineas: [{ asiento_id: "asiento-1", debito: 10, credito: 0 }],
        },
        consultas,
      ),
    );

    await getIngresosGastosMensual();

    const [asiento] = tabla(consultas, "asientos");
    expect(asiento).toBeDefined();
    expect(asiento?.columnas).toBe("id, fecha");
    expect(filtro(asiento, "gte", "fecha")).toBe("2026-06-01");
    expect(filtro(asiento, "neq", "origen_tipo")).toBe("transferencia");
    expect(asiento?.orden).toEqual(["fecha", "id"]);

    const lineas = tabla(consultas, "asiento_lineas");
    expect(lineas).toHaveLength(1);
    expect(lineas[0]?.columnas).toBe("asiento_id, debito, credito");
    expect(lineas[0]?.columnas).not.toContain("asientos!inner");
    expect(filtro(lineas[0], "in", "asiento_id")).toEqual(["asiento-1"]);
    expect(filtro(lineas[0], "in", "cuenta_id")).toEqual(["cuenta-banco"]);

    const orden = consultas.map((consulta) => consulta.tabla);
    expect(orden.indexOf("asientos")).toBeLessThan(orden.indexOf("asiento_lineas"));
  });

  test("sin asientos en la ventana devuelve 6 meses en cero y no consulta líneas", async () => {
    const consultas: Consulta[] = [];
    mocks.createClient.mockResolvedValue(
      clienteFalso({ cuentas: [CUENTA_BANCO], asientos: [], asiento_lineas: [] }, consultas),
    );

    const puntos = await getIngresosGastosMensual();

    expect(puntos.map((punto) => punto.clave)).toEqual([
      "2026-06",
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    expect(puntos.every((punto) => punto.ingresosCentavos === 0 && punto.gastosCentavos === 0)).toBe(true);
    expect(tabla(consultas, "asiento_lineas")).toHaveLength(0);
  });

  test("suma débitos como ingresos y créditos como gastos en su mes e ignora meses fuera", async () => {
    mocks.createClient.mockResolvedValue(
      clienteFalso(
        {
          cuentas: [CUENTA_BANCO],
          asientos: [
            { id: "asiento-noviembre", fecha: "2026-11-10" },
            { id: "asiento-junio", fecha: "2026-06-05" },
            { id: "asiento-mayo", fecha: "2026-05-31" },
            { id: "asiento-diciembre", fecha: "2026-12-01" },
          ],
          asiento_lineas: [
            { asiento_id: "asiento-noviembre", cuenta_id: "cuenta-banco", debito: 1500.5, credito: 0 },
            { asiento_id: "asiento-noviembre", cuenta_id: "cuenta-banco", debito: 0, credito: "200.25" },
            { asiento_id: "asiento-junio", cuenta_id: "cuenta-banco", debito: 100, credito: 0 },
            { asiento_id: "asiento-mayo", cuenta_id: "cuenta-banco", debito: 999, credito: 0 },
            { asiento_id: "asiento-diciembre", cuenta_id: "cuenta-banco", debito: 888, credito: 0 },
            { asiento_id: "asiento-fantasma", cuenta_id: "cuenta-banco", debito: 777, credito: 0 },
          ],
        },
        [],
      ),
    );

    const puntos = await getIngresosGastosMensual();
    const porClave = new Map(puntos.map((punto) => [punto.clave, punto]));

    expect(puntos).toHaveLength(6);
    expect(puntos[0]?.mes).toBe("Junio");
    expect(puntos[5]?.mes).toBe("Noviembre");
    expect(porClave.get("2026-11")).toMatchObject({ ingresosCentavos: 150_050, gastosCentavos: 20_025 });
    expect(porClave.get("2026-06")).toMatchObject({ ingresosCentavos: 10_000, gastosCentavos: 0 });
    expect(porClave.get("2026-05")).toBeUndefined();
    expect(porClave.get("2026-12")).toBeUndefined();
    expect(puntos.reduce((total, punto) => total + punto.ingresosCentavos, 0)).toBe(160_050);
    expect(puntos.reduce((total, punto) => total + punto.gastosCentavos, 0)).toBe(20_025);
  });

  test("propaga el error al leer asientos y no consulta líneas", async () => {
    const consultas: Consulta[] = [];
    mocks.createClient.mockResolvedValue(
      clienteFalso({ cuentas: [CUENTA_BANCO], asiento_lineas: [] }, consultas, {
        asientos: "canceling statement due to statement timeout",
      }),
    );

    await expect(getIngresosGastosMensual()).rejects.toThrow("canceling statement due to statement timeout");
    expect(tabla(consultas, "asiento_lineas")).toHaveLength(0);
  });

  test("propaga el error al leer las líneas", async () => {
    mocks.createClient.mockResolvedValue(
      clienteFalso(
        {
          cuentas: [CUENTA_BANCO],
          asientos: [{ id: "asiento-1", fecha: "2026-11-10" }],
        },
        [],
        { asiento_lineas: "boom" },
      ),
    );

    await expect(getIngresosGastosMensual()).rejects.toThrow("boom");
  });
});

describe("enriquecimiento de movimientos bancarios", () => {
  test("la referencia documental prefiere NCF y cae al número con #", () => {
    expect(referenciaDocumento("B0100000001", 15)).toBe("B0100000001");
    expect(referenciaDocumento(null, 15)).toBe("#15");
    expect(referenciaDocumento(null, null)).toBeNull();
  });

  test("enriquece una línea con contrapartida, contacto, facturas del pago y conciliación", async () => {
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

  test("cargarLineasCuenta consulta contrapartidas, RNC, documentos y conciliación sin N+1", () => {
    const codigo = readFileSync(join(process.cwd(), "src/lib/bancos/consultas.ts"), "utf8");
    const inicio = codigo.indexOf("export async function cargarLineasCuenta");
    const cuerpo = inicio === -1 ? "" : codigo.slice(inicio);

    expect(cuerpo).toContain("cargarContactosPorIds");
    expect(codigo).toContain('cliente.from("contactos").select("id, nombre, rnc_cedula")');
    expect(cuerpo).toContain("cargarContrapartidas");
    expect(cuerpo).toContain("cargarLineasConciliadas");
    expect(codigo).toContain('from("conciliacion_movimientos")');
    expect(codigo).toContain("pago_recibido_aplicaciones(facturas(numero, ncf))");
    expect(codigo).toContain("pago_proveedor_aplicaciones(facturas_proveedor(numero, ncf))");
    expect(codigo).toContain("consultarEnLotes");
    expect(codigo).toContain("paginarConsulta");
  });
});

describe("candado: la gráfica de bancos no vuelve al join lento", () => {
  function cuerpoDeLaFuncion(): string {
    const codigo = readFileSync(join(process.cwd(), "src/lib/bancos/consultas.ts"), "utf8");
    const inicio = codigo.indexOf("export async function getIngresosGastosMensual");
    if (inicio === -1) throw new Error("No existe getIngresosGastosMensual en src/lib/bancos/consultas.ts");
    const siguiente = codigo.indexOf("\nexport ", inicio + 1);
    return siguiente === -1 ? codigo.slice(inicio) : codigo.slice(inicio, siguiente);
  }

  test("prohíbe asientos!inner y filtrar asientos.fecha desde asiento_lineas", () => {
    const cuerpo = cuerpoDeLaFuncion();

    expect(
      cuerpo,
      "getIngresosGastosMensual debe leer asientos primero y luego sus líneas con consultarEnLotes",
    ).toMatch(/\.from\("asientos"\)/);
    expect(cuerpo, "Excluye las transferencias en la consulta de asientos").toMatch(
      /neq\("origen_tipo", "transferencia"\)/,
    );
    expect(
      cuerpo,
      "No vuelvas al join asientos!inner: recorre el histórico completo y agota el statement_timeout",
    ).not.toMatch(/asientos!inner/);
    expect(
      cuerpo,
      "No filtres asientos.fecha desde asiento_lineas: usa el rango de fechas en la consulta de asientos",
    ).not.toMatch(/\.gte\("asientos\.fecha"/);
  });
});
