import { beforeEach, describe, expect, test, vi } from "vitest";

import { calcularTorreControl, type TorreControl } from "@/lib/inventario/torre-control";
import type { Producto } from "@/lib/productos/productos";

const mocks = vi.hoisted(() => ({
  getRol: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
  obtenerTorreControl: vi.fn(),
}));

vi.mock("@/lib/auth/rol", () => ({ getRol: mocks.getRol }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/inventario/torre-control-consultas", () => ({ obtenerTorreControl: mocks.obtenerTorreControl }));

const { guardarMinimosCatalogo, listarCatalogoProductos } = await import("./catalogo-inventario");

const ALMACEN = "33333333-3333-4333-8333-333333333333";
const P_AGOTADO = "11111111-1111-4111-8111-111111111111";
const P_BAJO = "22222222-2222-4222-8222-222222222222";
const P_MARGEN = "44444444-4444-4444-8444-444444444444";
const P_DORMIDO = "55555555-5555-4555-8555-555555555555";
const P_CLASE_A = "66666666-6666-4666-8666-666666666666";

function productoDb(
  id: string,
  nombre: string,
  cantidad: number,
  precio: number,
  costo: number,
): Omit<Producto, "precios"> {
  return {
    id,
    nombre,
    tipo: "producto",
    referencia: null,
    descripcion: null,
    precio,
    itbis_tasa: 18,
    impuesto_id: null,
    inventariable: true,
    cantidad,
    costo,
    categoria_id: null,
    activo: true,
    unidad_medida: "Unidad",
    almacen_id: ALMACEN,
    vende_negativo: false,
    imagen_path: null,
  };
}

const PRODUCTOS_DB = [
  productoDb(P_AGOTADO, "Agotado", 0, 100, 50),
  productoDb(P_BAJO, "Bajo mínimo", 5, 100, 50),
  productoDb(P_MARGEN, "Margen bajo", 8, 100, 90),
  productoDb(P_DORMIDO, "Dormido", 10, 100, 50),
  productoDb(P_CLASE_A, "Rotación alta", 20, 100, 50),
];

function torrePrueba(): TorreControl {
  return calcularTorreControl({
    fechaCorte: "2026-12-01",
    productos: PRODUCTOS_DB.map((producto) => ({
      id: producto.id,
      nombre: producto.nombre,
      referencia: producto.referencia,
      categoriaId: null,
      activo: true,
      inventariable: true,
      cantidad: producto.cantidad,
      precioCentavos: Math.round(producto.precio * 100),
      costoCentavos: Math.round(producto.costo * 100),
      unidadMedida: "Unidad",
      creadoEn: producto.id === P_DORMIDO ? "2026-01-01" : "2026-10-01",
    })),
    existencias: PRODUCTOS_DB.map((producto) => ({
      productoId: producto.id,
      cantidad: producto.cantidad,
      minimo: producto.id === P_BAJO ? 10 : 0,
      maximo: null,
    })),
    categorias: [],
    ventas: [
      {
        productoId: P_CLASE_A,
        fecha: "2026-11-20",
        cantidad: 20,
        factorBase: 1,
        subtotalCentavos: 200_000,
        costoUnitarioCentavos: 5_000,
      },
    ],
    compras: [],
  });
}

type ResultadoConsulta = { data: unknown[]; error: null };
type ConsultaMock = {
  [K in "select" | "eq" | "or" | "is" | "in" | "order" | "range" | "limit"]: (...args: unknown[]) => ConsultaMock;
} & {
  returns: () => Promise<ResultadoConsulta>;
};

function consultaFalsa(data: unknown[]): ConsultaMock {
  const consulta: ConsultaMock = {
    select: () => consulta,
    eq: () => consulta,
    or: () => consulta,
    is: () => consulta,
    in: () => consulta,
    order: () => consulta,
    range: () => consulta,
    limit: () => consulta,
    returns: async () => ({ data, error: null }),
  };
  return consulta;
}

function prepararClienteLectura() {
  const consultas = new Map<string, ConsultaMock>([
    ["productos", consultaFalsa(PRODUCTOS_DB)],
    ["existencias", consultaFalsa([{ producto_id: P_MARGEN, almacen_id: ALMACEN, minimo: 3, maximo: 20 }])],
    ["almacenes", consultaFalsa([{ id: ALMACEN }])],
    ["producto_precios", consultaFalsa([{ producto_id: P_MARGEN, lista_id: ALMACEN, precio: 110 }])],
  ]);
  const from = vi.fn((tabla: string) => consultas.get(tabla) ?? consultaFalsa([]));
  mocks.createClient.mockResolvedValue({ from, rpc: vi.fn() });
}

function conRpc(resultado: { data?: unknown; error?: unknown }) {
  const rpc = vi.fn().mockResolvedValue(resultado);
  mocks.createClient.mockResolvedValue({ rpc });
  return rpc;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getRol.mockResolvedValue("admin");
});

describe("listarCatalogoProductos", () => {
  test("cuenta los filtros, filtra por alerta de margen y completa mínimos del almacén", async () => {
    prepararClienteLectura();
    mocks.obtenerTorreControl.mockResolvedValue(torrePrueba());

    const resultado = await listarCatalogoProductos({ pagina: 1, tamano: 25, q: "" }, "alerta-margen", "");

    expect(resultado.contadores).toEqual({
      todos: 5,
      agotados: 1,
      bajoMinimo: 1,
      alertaMargen: 1,
      dormidos: 1,
      claseA: 1,
    });
    expect(resultado.resumen.total).toBe(1);
    expect(resultado.filas).toHaveLength(1);
    expect(resultado.filas[0]?.id).toBe(P_MARGEN);
    expect(resultado.filas[0]?.inventario).toMatchObject({
      almacenId: ALMACEN,
      minimo: 3,
      maximo: 20,
      margenPct: 10,
      alertaMargen: true,
    });
    expect(resultado.filas[0]?.precios).toEqual([{ lista_id: ALMACEN, precio: 110 }]);
  });

  test("pagina después de aplicar el filtro rápido", async () => {
    prepararClienteLectura();
    mocks.obtenerTorreControl.mockResolvedValue(torrePrueba());

    const resultado = await listarCatalogoProductos({ pagina: 2, tamano: 2, q: "" }, "todos", "");

    expect(resultado.resumen).toMatchObject({ pagina: 2, totalPaginas: 3, total: 5, inicio: 3, fin: 4 });
    expect(resultado.filas.map((producto) => producto.id)).toEqual([P_MARGEN, P_DORMIDO]);
  });
});

describe("guardarMinimosCatalogo", () => {
  test("guarda cada cambio por RPC sin enviar almacen_id de primer nivel", async () => {
    const rpc = conRpc({ error: null });

    await expect(
      guardarMinimosCatalogo([
        { productoId: P_MARGEN, almacenId: ALMACEN, minimo: 3, maximo: 20.5 },
        { productoId: P_BAJO, almacenId: ALMACEN, minimo: 1.25, maximo: null },
      ]),
    ).resolves.toEqual({ ok: true, actualizados: 2 });

    expect(rpc).toHaveBeenNthCalledWith(1, "actualizar_producto", {
      p_id: P_MARGEN,
      p: { existencias: [{ almacen_id: ALMACEN, minimo: 3, maximo: 20.5 }] },
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "actualizar_producto", {
      p_id: P_BAJO,
      p: { existencias: [{ almacen_id: ALMACEN, minimo: 1.25, maximo: null }] },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard/productos");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard/inventario");
  });

  test("rechaza máximo menor que mínimo y decimales excesivos sin tocar la RPC", async () => {
    await expect(
      guardarMinimosCatalogo([{ productoId: P_MARGEN, almacenId: ALMACEN, minimo: 20, maximo: 10 }]),
    ).resolves.toEqual({ ok: false, error: "El máximo no puede ser menor que el mínimo." });
    await expect(
      guardarMinimosCatalogo([{ productoId: P_MARGEN, almacenId: ALMACEN, minimo: 1.234, maximo: null }]),
    ).resolves.toEqual({ ok: false, error: "El mínimo debe tener máximo 2 decimales." });
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  test("un lector no puede guardar y una lista vacía no llama la RPC", async () => {
    mocks.getRol.mockResolvedValue("lector");
    await expect(
      guardarMinimosCatalogo([{ productoId: P_MARGEN, almacenId: ALMACEN, minimo: 1, maximo: null }]),
    ).resolves.toEqual({ ok: false, error: "No tienes permiso para editar mínimos de inventario." });

    mocks.getRol.mockResolvedValue("contador");
    await expect(guardarMinimosCatalogo([])).resolves.toEqual({ ok: true, actualizados: 0 });
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});
