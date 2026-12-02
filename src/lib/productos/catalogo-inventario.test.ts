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

type ResultadoConsulta = { data: unknown[] | null; count?: number | null; error: null };
type FiltroFn = (fila: Record<string, unknown>) => boolean;

class ConsultaMock implements PromiseLike<ResultadoConsulta> {
  private readonly filtros: FiltroFn[] = [];
  private rango: [number, number] | null = null;
  private limite: number | null = null;
  private soloConteo: boolean;

  constructor(private readonly filas: Record<string, unknown>[]) {
    this.soloConteo = false;
  }

  select(_campos?: string, opciones?: { count?: string; head?: boolean }): this {
    if (opciones?.head) this.soloConteo = true;
    return this;
  }

  eq(columna: string, valor: unknown): this {
    this.filtros.push((fila) => fila[columna] === valor);
    return this;
  }

  gt(columna: string, valor: number): this {
    this.filtros.push((fila) => Number(fila[columna] ?? 0) > valor);
    return this;
  }

  or(): this {
    return this;
  }

  is(columna: string, valor: unknown): this {
    this.filtros.push((fila) => fila[columna] === valor);
    return this;
  }

  in(columna: string, valores: unknown[]): this {
    const conjunto = new Set(valores);
    this.filtros.push((fila) => conjunto.has(fila[columna]));
    return this;
  }

  order(): this {
    return this;
  }

  range(inicio: number, fin: number): this {
    this.rango = [inicio, fin];
    return this;
  }

  limit(cantidad: number): this {
    this.limite = cantidad;
    return this;
  }

  private resolver(): ResultadoConsulta {
    const filtradas = this.filas.filter((fila) => this.filtros.every((fn) => fn(fila)));
    if (this.soloConteo) {
      return { data: null, count: filtradas.length, error: null };
    }
    let salida = filtradas;
    if (this.rango) {
      salida = salida.slice(this.rango[0], this.rango[1] + 1);
    }
    if (this.limite !== null) {
      salida = salida.slice(0, this.limite);
    }
    return { data: salida, count: filtradas.length, error: null };
  }

  async returns(): Promise<ResultadoConsulta> {
    return this.resolver();
  }

  // biome-ignore lint/suspicious/noThenProperty: Supabase PostgrestFilterBuilder es PromiseLike y se resuelve con await.
  then<TResult1 = ResultadoConsulta, TResult2 = never>(
    onfulfilled?: ((value: ResultadoConsulta) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.resolver()).then(onfulfilled, onrejected);
  }
}

function prepararClienteLectura() {
  const tablas = new Map<string, Record<string, unknown>[]>([
    ["productos", PRODUCTOS_DB as unknown as Record<string, unknown>[]],
    [
      "existencias",
      [
        { producto_id: P_BAJO, almacen_id: ALMACEN, minimo: 10, maximo: 25 },
        { producto_id: P_MARGEN, almacen_id: ALMACEN, minimo: 3, maximo: 20 },
      ],
    ],
    ["almacenes", [{ id: ALMACEN, activo: true, es_principal: true }]],
    ["producto_precios", [{ producto_id: P_MARGEN, lista_id: ALMACEN, precio: 110 }]],
  ]);
  const from = vi.fn((tabla: string) => new ConsultaMock(tablas.get(tabla) ?? []));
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
  test("pagina en BD para todos sin invocar la torre de control", async () => {
    prepararClienteLectura();

    const resultado = await listarCatalogoProductos({ pagina: 2, tamano: 2, q: "" }, "todos", "");

    expect(mocks.obtenerTorreControl).not.toHaveBeenCalled();
    expect(resultado.contadores).toEqual({
      todos: 5,
      agotados: 1,
      bajoMinimo: null,
      alertaMargen: null,
      dormidos: null,
      claseA: null,
    });
    expect(resultado.resumen).toMatchObject({ pagina: 2, totalPaginas: 3, total: 5, inicio: 3, fin: 4 });
    expect(resultado.filas.map((producto) => producto.id)).toEqual([P_MARGEN, P_DORMIDO]);
  });

  test("filtra agotados y bajo mínimo sin invocar la torre de control", async () => {
    prepararClienteLectura();

    const agotados = await listarCatalogoProductos({ pagina: 1, tamano: 25, q: "" }, "agotados", "");
    expect(agotados.filas.map((producto) => producto.id)).toEqual([P_AGOTADO]);
    expect(agotados.contadores).toMatchObject({ todos: 5, agotados: 1, bajoMinimo: null });

    const bajoMinimo = await listarCatalogoProductos({ pagina: 1, tamano: 25, q: "" }, "bajo-minimo", "");
    expect(bajoMinimo.filas.map((producto) => producto.id)).toEqual([P_BAJO]);
    expect(bajoMinimo.contadores).toMatchObject({ todos: 5, agotados: 1, bajoMinimo: 1 });
    expect(mocks.obtenerTorreControl).not.toHaveBeenCalled();
  });

  test("filtra por alerta de margen sin torre de control y completa mínimos del almacén", async () => {
    prepararClienteLectura();

    const resultado = await listarCatalogoProductos({ pagina: 1, tamano: 25, q: "" }, "alerta-margen", "");

    expect(mocks.obtenerTorreControl).not.toHaveBeenCalled();
    expect(resultado.contadores).toEqual({
      todos: 5,
      agotados: 1,
      bajoMinimo: null,
      alertaMargen: 1,
      dormidos: null,
      claseA: null,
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

  test("solo invoca la torre de control en filtros de historial de ventas (dormidos y clase-a)", async () => {
    prepararClienteLectura();
    mocks.obtenerTorreControl.mockResolvedValue(torrePrueba());

    const dormidos = await listarCatalogoProductos({ pagina: 1, tamano: 25, q: "" }, "dormidos", "");
    expect(dormidos.filas.map((producto) => producto.id)).toEqual([P_DORMIDO]);
    expect(dormidos.contadores).toMatchObject({ dormidos: 1, claseA: null });

    const claseA = await listarCatalogoProductos({ pagina: 1, tamano: 25, q: "" }, "clase-a", "");
    expect(claseA.filas.map((producto) => producto.id)).toEqual([P_CLASE_A]);
    expect(claseA.contadores).toMatchObject({ dormidos: null, claseA: 1 });
    expect(mocks.obtenerTorreControl).toHaveBeenCalledTimes(2);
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
