import { beforeEach, describe, expect, test, vi } from "vitest";

import {
  type CompraTorreEntrada,
  calcularTorreControl,
  type DatosTorreControl,
  type ProductoTorreEntrada,
  type VentaTorreEntrada,
} from "./torre-control";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

const { obtenerTorreControl } = await import("./torre-control-consultas");

type Fila = Record<string, unknown>;

interface Filtro {
  operacion: "eq";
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

interface RespuestaRpc {
  data: unknown;
  error: { message: string } | null;
}

function clienteFalso(filas: Record<string, Fila[]>, consultas: Consulta[]) {
  const rpc = vi.fn((nombre: string, _args: Record<string, unknown>): Promise<RespuestaRpc> => {
    return Promise.resolve({ data: null, error: { message: `RPC no configurada: ${nombre}` } });
  });

  return {
    rpc,
    from(tabla: string) {
      const consulta: Consulta = { tabla, columnas: null, filtros: [], orden: [], desde: null, hasta: null };
      consultas.push(consulta);

      const consultaFalsa = {
        select(columnas: string) {
          consulta.columnas = columnas;
          return consultaFalsa;
        },
        eq(columna: string, valor: unknown) {
          consulta.filtros.push({ operacion: "eq", columna, valor });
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
          const filtradas = (filas[tabla] ?? []).filter((fila) =>
            consulta.filtros.every((filtro) => fila[filtro.columna] === filtro.valor),
          );
          const desde = consulta.desde ?? 0;
          const hasta = consulta.hasta ?? filtradas.length - 1;
          return Promise.resolve({ data: filtradas.slice(desde, hasta + 1), error: null });
        },
      };

      return consultaFalsa;
    },
  };
}

const CORTE = "2026-12-01";
const PRODUCTO_ID = "11111111-1111-4111-8111-111111111111";
const CATEGORIA_ID = "22222222-2222-4222-8222-222222222222";

const PRODUCTO_DB: Fila = {
  id: PRODUCTO_ID,
  nombre: "Cemento gris",
  referencia: "CEM-01",
  categoria_id: CATEGORIA_ID,
  activo: true,
  inventariable: true,
  precio: 100,
  costo: 50,
  cantidad: 20,
  unidad_medida: "Unidad",
  creado_en: "2026-01-01T00:00:00.000Z",
};

const PRODUCTO_TORRE: ProductoTorreEntrada = {
  id: PRODUCTO_ID,
  nombre: "Cemento gris",
  referencia: "CEM-01",
  categoriaId: CATEGORIA_ID,
  activo: true,
  inventariable: true,
  cantidad: 20,
  precioCentavos: 10_000,
  costoCentavos: 5_000,
  unidadMedida: "Unidad",
  creadoEn: "2026-01-01T00:00:00.000Z",
};

const EXISTENCIA_DB: Fila = { producto_id: PRODUCTO_ID, almacen_id: "almacen-1", cantidad: 20, minimo: 4, maximo: 30 };
const CATEGORIA_DB: Fila = { id: CATEGORIA_ID, nombre: "Materiales" };

const VENTAS_CRUDAS: VentaTorreEntrada[] = [
  {
    productoId: PRODUCTO_ID,
    fecha: "2026-11-25",
    cantidad: 1.5,
    factorBase: 2,
    subtotalCentavos: 30_000,
    costoUnitarioCentavos: 4_000,
  },
  {
    productoId: PRODUCTO_ID,
    fecha: "2026-11-25",
    cantidad: 0.25,
    factorBase: 4,
    subtotalCentavos: 5_500,
    costoUnitarioCentavos: 10_000,
  },
  {
    productoId: PRODUCTO_ID,
    fecha: "2026-11-25",
    cantidad: 1,
    factorBase: 1,
    subtotalCentavos: 12_000,
    costoUnitarioCentavos: 0,
  },
  {
    productoId: PRODUCTO_ID,
    fecha: "2026-11-20",
    cantidad: 2,
    factorBase: 1,
    subtotalCentavos: 20_000,
    costoUnitarioCentavos: 5_000,
  },
];

const COMPRAS_CRUDAS: CompraTorreEntrada[] = [
  {
    productoId: PRODUCTO_ID,
    fecha: "2026-09-20",
    creadoEn: "2026-09-20T10:00:00.000Z",
    ordenLinea: 1,
    cantidad: 1,
    factorBase: 1,
    costoUnitarioCentavos: 6_000,
  },
  {
    productoId: PRODUCTO_ID,
    fecha: "2026-10-10",
    creadoEn: "2026-10-10T10:00:00.000Z",
    ordenLinea: 2,
    cantidad: 1,
    factorBase: 1,
    costoUnitarioCentavos: 8_000,
  },
  {
    productoId: PRODUCTO_ID,
    fecha: "2026-11-01",
    creadoEn: "2026-11-01T10:00:00.000Z",
    ordenLinea: 3,
    cantidad: 2,
    factorBase: 2,
    costoUnitarioCentavos: 18_000,
  },
];

function agregadosRpc() {
  return {
    ventas: [
      {
        producto_id: PRODUCTO_ID,
        fecha: "2026-11-20",
        cantidad_base_con_costo: 2,
        subtotal_centavos_con_costo: 20_000,
        costo_total_centavos_con_costo: 10_000,
        cantidad_base_sin_costo: 0,
        subtotal_centavos_sin_costo: 0,
      },
      {
        producto_id: PRODUCTO_ID,
        fecha: "2026-11-25",
        cantidad_base_con_costo: 4,
        subtotal_centavos_con_costo: 35_500,
        costo_total_centavos_con_costo: 8_500,
        cantidad_base_sin_costo: 1,
        subtotal_centavos_sin_costo: 12_000,
      },
    ],
    compras: COMPRAS_CRUDAS.slice(1).map((compra) => ({
      producto_id: compra.productoId,
      fecha: compra.fecha,
      creado_en: compra.creadoEn,
      orden_linea: compra.ordenLinea,
      cantidad: compra.cantidad,
      factor_base: compra.factorBase,
      costo_unitario_centavos: compra.costoUnitarioCentavos,
    })),
  };
}

function datosCrudos(): DatosTorreControl {
  return {
    fechaCorte: CORTE,
    productos: [PRODUCTO_TORRE],
    existencias: [{ productoId: PRODUCTO_ID, cantidad: 20, minimo: 4, maximo: 30 }],
    categorias: [{ id: CATEGORIA_ID, nombre: "Materiales" }],
    ventas: VENTAS_CRUDAS,
    compras: COMPRAS_CRUDAS,
  };
}

function tablasBase() {
  return { productos: [PRODUCTO_DB], existencias: [EXISTENCIA_DB], categorias_productos: [CATEGORIA_DB] };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("obtenerTorreControl con agregados RPC", () => {
  test("produce exactamente la misma TorreControl que con las líneas crudas equivalentes", async () => {
    const consultas: Consulta[] = [];
    const falso = clienteFalso(tablasBase(), consultas);
    falso.rpc.mockResolvedValue({ data: agregadosRpc(), error: null });
    mocks.createClient.mockResolvedValue(falso);

    const resultado = await obtenerTorreControl(CORTE);
    const esperado = calcularTorreControl(datosCrudos());

    expect(resultado).toEqual(esperado);
    expect(falso.rpc).toHaveBeenCalledTimes(1);
    expect(falso.rpc).toHaveBeenCalledWith("inventario_torre_control_agregados", {
      p_fecha_desde: "2026-08-04",
      p_fecha_corte: CORTE,
    });
    expect(consultas.map((consulta) => consulta.tabla).sort()).toEqual([
      "categorias_productos",
      "existencias",
      "productos",
    ]);
    expect(agregadosRpc().ventas).toHaveLength(2);
    expect(VENTAS_CRUDAS).toHaveLength(4);
    expect(agregadosRpc().compras).toHaveLength(2);
    expect(COMPRAS_CRUDAS).toHaveLength(3);
  });

  test("propaga el error de la RPC agregada", async () => {
    const falso = clienteFalso(tablasBase(), []);
    falso.rpc.mockResolvedValue({ data: null, error: { message: "fallo controlado" } });
    mocks.createClient.mockResolvedValue(falso);

    await expect(obtenerTorreControl(CORTE)).rejects.toThrow("Fallo controlado");
  });

  test("rechaza una respuesta jsonb que no cumple el contrato", async () => {
    const falso = clienteFalso(tablasBase(), []);
    falso.rpc.mockResolvedValue({ data: { ventas: [{ producto_id: PRODUCTO_ID }], compras: [] }, error: null });
    mocks.createClient.mockResolvedValue(falso);

    await expect(obtenerTorreControl(CORTE)).rejects.toThrow(
      "Respuesta inválida de inventario_torre_control_agregados",
    );
  });
});

describe("candados de lectura agregada de torre de control", () => {
  test("usa la RPC directa y no vuelve a descargar líneas de documentos en lotes", () => {
    const codigo = readFileSync(join(process.cwd(), "src/lib/inventario/torre-control-consultas.ts"), "utf8");

    expect(codigo).toContain('cliente.rpc("inventario_torre_control_agregados"');
    expect(codigo).toContain("p_fecha_desde: fechaDesde");
    expect(codigo).toContain("p_fecha_corte: fechaCorte");
    expect(codigo.match(/\.rpc\(/g) ?? []).toHaveLength(1);
    expect(codigo).not.toMatch(/\.from\("facturas"\)/);
    expect(codigo).not.toMatch(/\.from\("factura_lineas"\)/);
    expect(codigo).not.toMatch(/\.from\("facturas_proveedor"\)/);
    expect(codigo).not.toMatch(/\.from\("facturas_proveedor_lineas"\)/);
    expect(codigo).not.toMatch(/consultarEnLotes|dividirEnLotes|ejecutarConConcurrencia/);
  });
});
