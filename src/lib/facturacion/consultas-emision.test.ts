import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ENV_ECF_EMISION_HABILITADA } from "@/lib/ecf/estado-modulo";

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

const { getFacturasLista, getResumenEmisionFacturas } = await import("./consultas");

type Fila = Record<string, unknown>;

interface OpcionesSelectFalso {
  count?: "exact";
  head?: boolean;
}

interface FiltroFalso {
  operacion: "eq" | "in" | "ilike" | "not" | "lt";
  columna: string;
  operador?: string;
  valor: unknown;
}

interface OrdenFalso {
  columna: string;
  ascendente: boolean;
}

interface RegistroConsulta {
  tabla: string;
  columnas: string | null;
  opcionesSelect: OpcionesSelectFalso | null;
  filtros: FiltroFalso[];
  ordenes: OrdenFalso[];
  rango: { desde: number; hasta: number } | null;
  limite: number | null;
  condicionesOr: string[];
}

interface ResultadoFalso {
  data: Fila[] | null;
  error: null;
  count: number;
}

interface BuilderFalso {
  select(columnas: string, opciones?: OpcionesSelectFalso): BuilderFalso;
  eq(columna: string, valor: unknown): BuilderFalso;
  in(columna: string, valor: readonly unknown[]): BuilderFalso;
  ilike(columna: string, valor: string): BuilderFalso;
  not(columna: string, operador: string, valor: unknown): BuilderFalso;
  lt(columna: string, valor: unknown): BuilderFalso;
  or(condicion: string): BuilderFalso;
  order(columna: string, opciones?: { ascending?: boolean }): BuilderFalso;
  range(desde: number, hasta: number): BuilderFalso;
  limit(limite: number): BuilderFalso;
  returns(): Promise<ResultadoFalso>;
  then(onResuelto: (resultado: ResultadoFalso) => unknown, onRechazado?: (error: unknown) => unknown): Promise<unknown>;
}

function coincideIlike(valor: unknown, patron: string): boolean {
  const expresion = patron.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*");
  return new RegExp(`^${expresion}$`, "i").test(String(valor ?? ""));
}

function cumpleFiltro(fila: Fila, filtro: FiltroFalso): boolean {
  const actual = fila[filtro.columna];
  if (filtro.operacion === "eq") return actual === filtro.valor;
  if (filtro.operacion === "in") return Array.isArray(filtro.valor) && filtro.valor.includes(actual);
  if (filtro.operacion === "ilike") return coincideIlike(actual, String(filtro.valor));
  if (filtro.operacion === "not") return filtro.operador === "is" && filtro.valor === null ? actual !== null : true;
  if (filtro.operacion === "lt") return Number(actual) < Number(filtro.valor);
  return true;
}

function compararValores(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a ?? "").localeCompare(String(b ?? ""));
}

function crearBuilderFalso(tabla: string, filasBase: readonly Fila[], registros: RegistroConsulta[]): BuilderFalso {
  const registro: RegistroConsulta = {
    tabla,
    columnas: null,
    opcionesSelect: null,
    filtros: [],
    ordenes: [],
    rango: null,
    limite: null,
    condicionesOr: [],
  };
  registros.push(registro);

  function ejecutar(): ResultadoFalso {
    let filas = filasBase.filter((fila) => registro.filtros.every((filtro) => cumpleFiltro(fila, filtro)));
    if (registro.ordenes.length > 0) {
      filas = [...filas].sort((a, b) => {
        for (const orden of registro.ordenes) {
          const comparacion = compararValores(a[orden.columna], b[orden.columna]);
          if (comparacion !== 0) return orden.ascendente ? comparacion : -comparacion;
        }
        return 0;
      });
    }

    const total = filas.length;
    if (registro.limite !== null) filas = filas.slice(0, registro.limite);
    if (registro.rango) filas = filas.slice(registro.rango.desde, registro.rango.hasta + 1);

    return { data: registro.opcionesSelect?.head === true ? null : filas, error: null, count: total };
  }

  const builder: BuilderFalso = {
    select(columnas, opciones) {
      registro.columnas = columnas;
      registro.opcionesSelect = opciones ?? null;
      return builder;
    },
    eq(columna, valor) {
      registro.filtros.push({ operacion: "eq", columna, valor });
      return builder;
    },
    in(columna, valor) {
      registro.filtros.push({ operacion: "in", columna, valor: [...valor] });
      return builder;
    },
    ilike(columna, valor) {
      registro.filtros.push({ operacion: "ilike", columna, valor });
      return builder;
    },
    not(columna, operador, valor) {
      registro.filtros.push({ operacion: "not", columna, operador, valor });
      return builder;
    },
    lt(columna, valor) {
      registro.filtros.push({ operacion: "lt", columna, valor });
      return builder;
    },
    or(condicion) {
      registro.condicionesOr.push(condicion);
      return builder;
    },
    order(columna, opciones) {
      registro.ordenes.push({ columna, ascendente: opciones?.ascending !== false });
      return builder;
    },
    range(desde, hasta) {
      registro.rango = { desde, hasta };
      return builder;
    },
    limit(limite) {
      registro.limite = limite;
      return builder;
    },
    returns() {
      return Promise.resolve(ejecutar());
    },
    // biome-ignore lint/suspicious/noThenProperty: El mock debe ser thenable porque el resumen de emisión awaita la consulta PostgREST sin llamar `.returns()`.
    then(onResuelto, onRechazado) {
      return Promise.resolve(ejecutar()).then(onResuelto, onRechazado);
    },
  };

  return builder;
}

function clienteFalso(tablas: Record<string, Fila[]>, registros: RegistroConsulta[] = []) {
  return {
    from: vi.fn((tabla: string) => crearBuilderFalso(tabla, tablas[tabla] ?? [], registros)),
  };
}

function facturaFalsa(numero: number, ncf: string): Fila {
  return {
    id: `factura-${numero}`,
    numero,
    ncf,
    tipo_comprobante: "15",
    contacto_id: "contacto-1",
    fecha: "2026-01-15",
    vencimiento: "2026-01-15",
    total: 100,
    pagado: 0,
    credito: 0,
    retenido: 0,
    estado: "abierta",
    contactos: { nombre: "Cliente de prueba" },
  };
}

function envioFalso(documentoId: string, estado: string, updatedAt = "2026-01-15T10:00:00.000Z"): Fila {
  return {
    id: `envio-${documentoId}-${estado}`,
    rnc_emisor: "131488791",
    documento_tipo: "factura",
    documento_id: documentoId,
    tipo_ecf: "31",
    encf: "E310000000001",
    es_rfce: false,
    ambiente: "testecf",
    estado,
    track_id: null,
    codigo_seguridad: null,
    url_qr: null,
    fecha_hora_firma: null,
    mensajes: null,
    intentos: 0,
    ultimo_intento_at: null,
    updated_at: updatedAt,
  };
}

let valorPrevioEmisionHabilitada: string | undefined;

beforeEach(() => {
  valorPrevioEmisionHabilitada = process.env[ENV_ECF_EMISION_HABILITADA];
  delete process.env[ENV_ECF_EMISION_HABILITADA];
  vi.clearAllMocks();
});

afterEach(() => {
  if (valorPrevioEmisionHabilitada === undefined) delete process.env[ENV_ECF_EMISION_HABILITADA];
  else process.env[ENV_ECF_EMISION_HABILITADA] = valorPrevioEmisionHabilitada;
});

describe("resumen de emisión con el candado e-CF apagado", () => {
  it("devuelve cero en ambas tarjetas sin consultar Supabase", async () => {
    mocks.createClient.mockResolvedValue(clienteFalso({}));

    await expect(getResumenEmisionFacturas()).resolves.toEqual({ sinEmision: 0, enProceso: 0 });
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("devuelve listas vacías para sin_emision y en_proceso sin consultar Supabase", async () => {
    mocks.createClient.mockResolvedValue(clienteFalso({}));

    for (const emision of ["sin_emision", "en_proceso"] as const) {
      const resultado = await getFacturasLista({ pagina: 1, tamano: 10, q: "", emision });
      expect(resultado.filas).toEqual([]);
      expect(resultado.resumen).toMatchObject({ total: 0, totalPaginas: 1, inicio: 0, fin: 0 });
    }
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});

describe("conteo operativo cuando ECF_EMISION_HABILITADA=ACTIVA", () => {
  beforeEach(() => {
    process.env[ENV_ECF_EMISION_HABILITADA] = "ACTIVA";
  });

  it("mantiene el conteo actual de comprobantes electrónicos sin envío activo", async () => {
    const facturas = [
      facturaFalsa(105, "E310000000105"),
      facturaFalsa(104, "E310000000104"),
      facturaFalsa(103, "E310000000103"),
      facturaFalsa(102, "E310000000102"),
      facturaFalsa(101, "B020000000101"),
    ];
    const envios = [
      envioFalso("factura-105", "aceptado"),
      envioFalso("factura-104", "pendiente"),
      envioFalso("factura-103", "en_proceso"),
      envioFalso("factura-102", "rechazado"),
    ];
    mocks.createClient.mockResolvedValue(clienteFalso({ facturas, ecf_envios: envios }));

    await expect(getResumenEmisionFacturas()).resolves.toEqual({ sinEmision: 1, enProceso: 2 });
  });

  it("mantiene sin_emision con e-NCF sin envío o rechazados, excluyendo emitidos y en proceso", async () => {
    const facturas = [
      facturaFalsa(105, "E310000000105"),
      facturaFalsa(104, "E310000000104"),
      facturaFalsa(103, "E310000000103"),
      facturaFalsa(102, "E310000000102"),
      facturaFalsa(101, "B020000000101"),
    ];
    const envios = [
      envioFalso("factura-105", "aceptado"),
      envioFalso("factura-103", "rechazado"),
      envioFalso("factura-102", "pendiente"),
    ];
    mocks.createClient.mockResolvedValue(clienteFalso({ facturas, ecf_envios: envios }));

    const resultado = await getFacturasLista({ pagina: 1, tamano: 10, q: "", emision: "sin_emision" });

    expect(resultado.filas.map((fila) => fila.id)).toEqual(["factura-104", "factura-103"]);
    expect(resultado.resumen.total).toBe(2);
  });

  it("mantiene en_proceso limitado a envíos pendientes o en proceso de e-NCF", async () => {
    const facturas = [
      facturaFalsa(105, "E310000000105"),
      facturaFalsa(104, "E310000000104"),
      facturaFalsa(103, "E310000000103"),
      facturaFalsa(102, "E310000000102"),
      facturaFalsa(101, "B020000000101"),
    ];
    const envios = [
      envioFalso("factura-105", "pendiente"),
      envioFalso("factura-104", "en_proceso"),
      envioFalso("factura-103", "aceptado"),
    ];
    mocks.createClient.mockResolvedValue(clienteFalso({ facturas, ecf_envios: envios }));

    const resultado = await getFacturasLista({ pagina: 1, tamano: 10, q: "", emision: "en_proceso" });

    expect(resultado.filas.map((fila) => fila.id)).toEqual(["factura-105", "factura-104"]);
    expect(resultado.resumen.total).toBe(2);
  });
});
