"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { getRol } from "@/lib/auth/rol";
import { valorACentavos } from "@/lib/facturacion/calculo";
import { mensajeErrorRpc } from "@/lib/facturacion/errores";
import type { PrecioLista } from "@/lib/inventario/tipos";
import { type ClaseAbc, type TorreControl, UMBRAL_MARGEN_PCT_DEFECTO } from "@/lib/inventario/torre-control";
import { obtenerTorreControl } from "@/lib/inventario/torre-control-consultas";
import { limpiarBusqueda, patronIlike } from "@/lib/listas/busqueda";
import { type OpcionesLista, type ResumenPagina, resumirPagina, TAMANO_PAGINA_DEFECTO } from "@/lib/listas/parametros";
import { paginarConsulta } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";

import { type Producto, SIN_CATEGORIA } from "./productos";

export type EstadoStockCatalogo = "agotado" | "bajo-minimo" | "normal" | "negativo";
export type FiltroCatalogoProductos = "todos" | "agotados" | "bajo-minimo" | "alerta-margen" | "dormidos" | "clase-a";

export interface InventarioProductoCatalogo {
  almacenId: string | null;
  minimo: number | null;
  maximo: number | null;
  claseAbc: ClaseAbc | null;
  margenPct: number | null;
  estadoStock: EstadoStockCatalogo | null;
  alertaMargen: boolean;
  dormido: boolean;
}

export interface ProductoCatalogo extends Producto {
  inventario: InventarioProductoCatalogo;
}

export interface ContadoresCatalogoProductos {
  todos: number;
  agotados: number;
  bajoMinimo: number | null;
  alertaMargen: number | null;
  dormidos: number | null;
  claseA: number | null;
}

export interface ResultadoCatalogoProductos {
  filas: ProductoCatalogo[];
  resumen: ResumenPagina;
  contadores: ContadoresCatalogoProductos;
  filtro: FiltroCatalogoProductos;
  categoria: string;
}

export interface CambioMinimoCatalogo {
  productoId: string;
  almacenId: string;
  minimo: number;
  maximo: number | null;
}

export type ResultadoGuardarMinimosCatalogo = { ok: true; actualizados: number } | { ok: false; error: string };

const CAMPOS_PRODUCTO =
  "id, nombre, tipo, referencia, descripcion, precio, itbis_tasa, impuesto_id, inventariable, cantidad, costo, categoria_id, activo, unidad_medida, almacen_id, vende_negativo, imagen_path";

type ClienteSupabase = Awaited<ReturnType<typeof createClient>>;
type ProductoBaseCatalogo = Omit<Producto, "precios">;

interface ExistenciaCatalogoFila {
  producto_id: string;
  almacen_id: string;
  minimo: number;
  maximo: number | null;
}

interface ReferenciasTorre {
  bajoMinimo: ReadonlySet<string>;
  alertasMargen: ReadonlyMap<string, number>;
  dormidos: ReadonlySet<string>;
  abc: ReadonlyMap<string, ClaseAbc>;
}

interface ErrorConsulta {
  message: string;
  code?: string | null;
}

function lanzarSiError(error: ErrorConsulta | null): void {
  if (error) throw new Error(mensajeErrorRpc(error));
}

function normalizarFiltro(valor: string): FiltroCatalogoProductos {
  if (
    valor === "agotados" ||
    valor === "bajo-minimo" ||
    valor === "alerta-margen" ||
    valor === "dormidos" ||
    valor === "clase-a"
  ) {
    return valor;
  }
  return "todos";
}

function normalizarCategoria(valor: string): string {
  const categoria = valor.trim();
  if (categoria === "") return "";
  if (categoria === SIN_CATEGORIA || z.uuid().safeParse(categoria).success) return categoria;
  return "";
}

function margenCentesimas(precio: number, costo: number): number | null {
  const precioCentavos = valorACentavos(precio);
  const costoCentavos = valorACentavos(costo);
  if (precioCentavos <= 0 || costoCentavos <= 0) return null;
  return Math.round(((precioCentavos - costoCentavos) * 10000) / precioCentavos);
}

function margenPctDesdeCentesimas(centesimas: number | null): number | null {
  return centesimas === null ? null : centesimas / 100;
}

function prepararReferenciasTorre(torre: TorreControl): ReferenciasTorre {
  return {
    bajoMinimo: new Set(torre.kpis.bajoMinimo.productos.map((producto) => producto.productoId)),
    alertasMargen: new Map(
      torre.kpis.alertasMargen.productos.map((producto) => [producto.productoId, producto.margenPct]),
    ),
    dormidos: new Set(torre.kpis.capitalDormido.productos.map((producto) => producto.productoId)),
    abc: new Map(torre.abc.items.map((item) => [item.productoId, item.clase])),
  };
}

function estadoStockCatalogo(
  producto: ProductoBaseCatalogo,
  referencias: ReferenciasTorre,
): EstadoStockCatalogo | null {
  if (!producto.activo || producto.tipo !== "producto" || !producto.inventariable) return null;
  if (producto.cantidad < 0) return "negativo";
  if (producto.cantidad === 0) return "agotado";
  if (referencias.bajoMinimo.has(producto.id)) return "bajo-minimo";
  return "normal";
}

function tieneAlertaMargenLocal(producto: ProductoBaseCatalogo): boolean {
  if (!producto.activo) return false;
  const precioCentavos = valorACentavos(producto.precio);
  const costoCentavos = valorACentavos(producto.costo);
  if (precioCentavos <= 0 || costoCentavos <= 0) return false;
  return (precioCentavos - costoCentavos) * 100 < precioCentavos * UMBRAL_MARGEN_PCT_DEFECTO;
}

const LOTE_IDS = 200;

function estadoStockLocal(producto: ProductoBaseCatalogo, minimoTotal: number): EstadoStockCatalogo | null {
  if (!producto.activo || producto.tipo !== "producto" || !producto.inventariable) return null;
  if (producto.cantidad < 0) return "negativo";
  if (producto.cantidad === 0) return "agotado";
  if (minimoTotal > 0 && producto.cantidad <= minimoTotal) return "bajo-minimo";
  return "normal";
}

function enriquecerLocal(
  producto: ProductoBaseCatalogo,
  referencias: ReferenciasTorre | null = null,
): ProductoCatalogo {
  const margenC = margenCentesimas(producto.precio, producto.costo);
  const margenTorre = referencias?.alertasMargen.get(producto.id);
  const margen = margenTorre ?? margenPctDesdeCentesimas(margenC);
  const alertaMargen = referencias ? referencias.alertasMargen.has(producto.id) : tieneAlertaMargenLocal(producto);

  return {
    ...producto,
    precios: [],
    inventario: {
      almacenId: null,
      minimo: null,
      maximo: null,
      claseAbc: producto.activo ? (referencias?.abc.get(producto.id) ?? null) : null,
      margenPct: margen,
      estadoStock: referencias ? estadoStockCatalogo(producto, referencias) : estadoStockLocal(producto, 0),
      alertaMargen,
      dormido: referencias ? referencias.dormidos.has(producto.id) : false,
    },
  };
}

function sumarMinimos(filas: readonly ExistenciaCatalogoFila[]): number {
  const centesimas = filas.reduce(
    (suma, fila) => suma + (Number.isFinite(fila.minimo) ? Math.round(fila.minimo * 100) : 0),
    0,
  );
  return Number((centesimas / 100).toFixed(2));
}

async function cargarExistenciasVisibles(
  supabase: ClienteSupabase,
  productos: readonly ProductoCatalogo[],
): Promise<Map<string, ExistenciaCatalogoFila[]>> {
  const ids = productos
    .filter((producto) => producto.tipo === "producto" && producto.inventariable)
    .map((producto) => producto.id);
  const porProducto = new Map<string, ExistenciaCatalogoFila[]>();
  if (ids.length === 0) return porProducto;

  const { data, error } = await supabase
    .from("existencias")
    .select("producto_id, almacen_id, minimo, maximo")
    .in("producto_id", ids)
    .returns<ExistenciaCatalogoFila[]>();
  lanzarSiError(error);

  for (const fila of data ?? []) {
    const actuales = porProducto.get(fila.producto_id) ?? [];
    actuales.push(fila);
    porProducto.set(fila.producto_id, actuales);
  }
  return porProducto;
}

async function cargarAlmacenPrincipal(supabase: ClienteSupabase): Promise<string | null> {
  const { data, error } = await supabase
    .from("almacenes")
    .select("id")
    .eq("activo", true)
    .eq("es_principal", true)
    .limit(1)
    .returns<{ id: string }[]>();
  lanzarSiError(error);
  return data?.[0]?.id ?? null;
}

function existenciaPrincipal(
  producto: ProductoCatalogo,
  existencias: ReadonlyMap<string, ExistenciaCatalogoFila[]>,
  almacenPrincipal: string | null,
): { almacenId: string | null; fila: ExistenciaCatalogoFila | null } {
  const filas = existencias.get(producto.id) ?? [];
  const almacenId = producto.almacen_id ?? almacenPrincipal ?? filas[0]?.almacen_id ?? null;
  if (almacenId === null) return { almacenId: null, fila: null };
  return { almacenId, fila: filas.find((fila) => fila.almacen_id === almacenId) ?? null };
}

async function cargarPreciosVisibles(
  supabase: ClienteSupabase,
  productos: readonly ProductoCatalogo[],
): Promise<Map<string, PrecioLista[]>> {
  const preciosPorProducto = new Map<string, PrecioLista[]>();
  const ids = productos.map((producto) => producto.id);
  if (ids.length === 0) return preciosPorProducto;

  const { data, error } = await supabase
    .from("producto_precios")
    .select("producto_id, lista_id, precio")
    .in("producto_id", ids)
    .returns<{ producto_id: string; lista_id: string; precio: number }[]>();
  if (error) return preciosPorProducto;

  for (const fila of data ?? []) {
    const actuales = preciosPorProducto.get(fila.producto_id) ?? [];
    actuales.push({ lista_id: fila.lista_id, precio: fila.precio });
    preciosPorProducto.set(fila.producto_id, actuales);
  }
  for (const preciosProducto of preciosPorProducto.values()) {
    preciosProducto.sort(
      (a, b) => valorACentavos(a.precio) - valorACentavos(b.precio) || a.lista_id.localeCompare(b.lista_id),
    );
  }
  return preciosPorProducto;
}

async function completarFilasVisibles(
  supabase: ClienteSupabase,
  productos: readonly ProductoCatalogo[],
): Promise<ProductoCatalogo[]> {
  const [existencias, almacenPrincipal, precios] = await Promise.all([
    cargarExistenciasVisibles(supabase, productos),
    cargarAlmacenPrincipal(supabase),
    cargarPreciosVisibles(supabase, productos),
  ]);

  return productos.map((producto) => {
    const conPrecios = { ...producto, precios: precios.get(producto.id) ?? [] };
    if (producto.tipo !== "producto" || !producto.inventariable) return conPrecios;

    const filasProd = existencias.get(producto.id) ?? [];
    const existencia = existenciaPrincipal(producto, existencias, almacenPrincipal);
    const minimoTotal = sumarMinimos(filasProd);
    const estado =
      conPrecios.inventario.estadoStock === "normal" && minimoTotal > 0 && producto.cantidad <= minimoTotal
        ? "bajo-minimo"
        : conPrecios.inventario.estadoStock;
    return {
      ...conPrecios,
      inventario: {
        ...conPrecios.inventario,
        almacenId: existencia.almacenId,
        minimo: existencia.fila?.minimo ?? 0,
        maximo: existencia.fila?.maximo ?? null,
        estadoStock: estado,
      },
    };
  });
}

function aplicarFiltrosBase<
  T extends { or: (f: string) => T; is: (c: string, v: null) => T; eq: (c: string, v: string) => T },
>(consulta: T, q: string, categoria: string): T {
  let resultado = consulta;
  if (q) {
    const patron = patronIlike(q);
    resultado = resultado.or(`nombre.ilike.${patron},referencia.ilike.${patron}`);
  }
  if (categoria === SIN_CATEGORIA) resultado = resultado.is("categoria_id", null);
  else if (categoria) resultado = resultado.eq("categoria_id", categoria);
  return resultado;
}

async function contarBaseCatalogo(
  supabase: ClienteSupabase,
  q: string,
  categoria: string,
): Promise<{ todos: number; agotados: number }> {
  const consultaTodos = aplicarFiltrosBase(
    supabase.from("productos").select("id", { count: "exact", head: true }),
    q,
    categoria,
  );
  const consultaAgotados = aplicarFiltrosBase(
    supabase
      .from("productos")
      .select("id", { count: "exact", head: true })
      .eq("activo", true)
      .eq("tipo", "producto")
      .eq("inventariable", true)
      .eq("cantidad", 0),
    q,
    categoria,
  );

  const [resTodos, resAgotados] = await Promise.all([consultaTodos, consultaAgotados]);
  lanzarSiError(resTodos.error);
  lanzarSiError(resAgotados.error);

  return {
    todos: resTodos.count ?? 0,
    agotados: resAgotados.count ?? 0,
  };
}

async function cargarProductosPorIds(
  supabase: ClienteSupabase,
  ids: readonly string[],
  q: string,
  categoria: string,
): Promise<ProductoBaseCatalogo[]> {
  if (ids.length === 0) return [];
  const lotes: string[][] = [];
  for (let i = 0; i < ids.length; i += LOTE_IDS) lotes.push(ids.slice(i, i + LOTE_IDS));

  const resultados = await Promise.all(
    lotes.map(async (lote) => {
      const consulta = aplicarFiltrosBase(
        supabase.from("productos").select(CAMPOS_PRODUCTO).in("id", lote),
        q,
        categoria,
      );
      const res = await consulta.order("nombre").order("id").returns<ProductoBaseCatalogo[]>();
      lanzarSiError(res.error);
      return res.data ?? [];
    }),
  );

  return resultados
    .flat()
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }) || a.id.localeCompare(b.id));
}

async function listarPaginaDirecta(
  supabase: ClienteSupabase,
  opciones: OpcionesLista,
  filtro: "todos" | "agotados",
  q: string,
  categoria: string,
): Promise<ResultadoCatalogoProductos> {
  const contadoresBase = await contarBaseCatalogo(supabase, q, categoria);
  const total = filtro === "agotados" ? contadoresBase.agotados : contadoresBase.todos;
  const resumen = resumirPagina(opciones.pagina, opciones.tamano, total);
  const inicio = (resumen.pagina - 1) * opciones.tamano;
  const fin = inicio + opciones.tamano - 1;

  let base = supabase.from("productos").select(CAMPOS_PRODUCTO);
  if (filtro === "agotados") {
    base = base.eq("activo", true).eq("tipo", "producto").eq("inventariable", true).eq("cantidad", 0);
  }
  const consulta = aplicarFiltrosBase(base, q, categoria);
  const res =
    total === 0
      ? { data: [] as ProductoBaseCatalogo[], error: null }
      : await consulta.order("nombre").order("id").range(inicio, fin).returns<ProductoBaseCatalogo[]>();
  lanzarSiError(res.error);

  const visibles = (res.data ?? []).map((producto) => enriquecerLocal(producto));

  return {
    filas: await completarFilasVisibles(supabase, visibles),
    resumen,
    contadores: {
      todos: contadoresBase.todos,
      agotados: contadoresBase.agotados,
      bajoMinimo: null,
      alertaMargen: null,
      dormidos: null,
      claseA: null,
    },
    filtro,
    categoria,
  };
}

async function listarPorBajoMinimo(
  supabase: ClienteSupabase,
  opciones: OpcionesLista,
  q: string,
  categoria: string,
): Promise<ResultadoCatalogoProductos> {
  const [contadoresBase, existenciasRes] = await Promise.all([
    contarBaseCatalogo(supabase, q, categoria),
    paginarConsulta((inicio, fin) =>
      supabase
        .from("existencias")
        .select("producto_id, almacen_id, minimo, maximo")
        .gt("minimo", 0)
        .order("producto_id")
        .order("almacen_id")
        .range(inicio, fin)
        .returns<ExistenciaCatalogoFila[]>(),
    ),
  ]);
  lanzarSiError(existenciasRes.error);

  const minimosCentesimasPorProducto = new Map<string, number>();
  for (const fila of existenciasRes.data ?? []) {
    const adicional = Number.isFinite(fila.minimo) && fila.minimo > 0 ? centesimasCantidad(fila.minimo) : 0;
    minimosCentesimasPorProducto.set(
      fila.producto_id,
      (minimosCentesimasPorProducto.get(fila.producto_id) ?? 0) + adicional,
    );
  }

  const candidatos = await cargarProductosPorIds(supabase, [...minimosCentesimasPorProducto.keys()], q, categoria);
  const filtrados = candidatos
    .filter((producto) => {
      if (!producto.activo || producto.tipo !== "producto" || !producto.inventariable) return false;
      const minimoCentesimas = minimosCentesimasPorProducto.get(producto.id) ?? 0;
      const stockCentesimas = centesimasCantidad(producto.cantidad);
      return stockCentesimas > 0 && minimoCentesimas > 0 && stockCentesimas <= minimoCentesimas;
    })
    .map((producto) => {
      const enriquecido = enriquecerLocal(producto);
      return {
        ...enriquecido,
        inventario: {
          ...enriquecido.inventario,
          estadoStock: "bajo-minimo" as const,
        },
      };
    });

  const resumen = resumirPagina(opciones.pagina, opciones.tamano, filtrados.length);
  const inicio = (resumen.pagina - 1) * opciones.tamano;
  const visibles = filtrados.slice(inicio, inicio + opciones.tamano);

  return {
    filas: await completarFilasVisibles(supabase, visibles),
    resumen,
    contadores: {
      todos: contadoresBase.todos,
      agotados: contadoresBase.agotados,
      bajoMinimo: filtrados.length,
      alertaMargen: null,
      dormidos: null,
      claseA: null,
    },
    filtro: "bajo-minimo",
    categoria,
  };
}

async function listarPorAlertaMargen(
  supabase: ClienteSupabase,
  opciones: OpcionesLista,
  q: string,
  categoria: string,
): Promise<ResultadoCatalogoProductos> {
  const [contadoresBase, productosRes] = await Promise.all([
    contarBaseCatalogo(supabase, q, categoria),
    paginarConsulta((inicio, fin) =>
      aplicarFiltrosBase(
        supabase.from("productos").select(CAMPOS_PRODUCTO).eq("activo", true).gt("precio", 0).gt("costo", 0),
        q,
        categoria,
      )
        .order("nombre")
        .order("id")
        .range(inicio, fin)
        .returns<ProductoBaseCatalogo[]>(),
    ),
  ]);
  lanzarSiError(productosRes.error);

  const filtrados = (productosRes.data ?? [])
    .map((producto) => enriquecerLocal(producto))
    .filter((producto) => producto.inventario.alertaMargen);

  const resumen = resumirPagina(opciones.pagina, opciones.tamano, filtrados.length);
  const inicio = (resumen.pagina - 1) * opciones.tamano;
  const visibles = filtrados.slice(inicio, inicio + opciones.tamano);

  return {
    filas: await completarFilasVisibles(supabase, visibles),
    resumen,
    contadores: {
      todos: contadoresBase.todos,
      agotados: contadoresBase.agotados,
      bajoMinimo: null,
      alertaMargen: filtrados.length,
      dormidos: null,
      claseA: null,
    },
    filtro: "alerta-margen",
    categoria,
  };
}

async function listarPorTorre(
  supabase: ClienteSupabase,
  opciones: OpcionesLista,
  filtro: "dormidos" | "clase-a",
  q: string,
  categoria: string,
): Promise<ResultadoCatalogoProductos> {
  const [contadoresBase, torre] = await Promise.all([
    contarBaseCatalogo(supabase, q, categoria),
    obtenerTorreControl(),
  ]);
  const referencias = prepararReferenciasTorre(torre);
  const idsObjetivo =
    filtro === "dormidos"
      ? [...referencias.dormidos]
      : [...referencias.abc.entries()].filter(([, clase]) => clase === "A").map(([id]) => id);

  const candidatos = await cargarProductosPorIds(supabase, idsObjetivo, q, categoria);
  const filtrados = candidatos.map((producto) => enriquecerLocal(producto, referencias));
  const resumen = resumirPagina(opciones.pagina, opciones.tamano, filtrados.length);
  const inicio = (resumen.pagina - 1) * opciones.tamano;
  const visibles = filtrados.slice(inicio, inicio + opciones.tamano);

  return {
    filas: await completarFilasVisibles(supabase, visibles),
    resumen,
    contadores: {
      todos: contadoresBase.todos,
      agotados: contadoresBase.agotados,
      bajoMinimo: null,
      alertaMargen: null,
      dormidos: filtro === "dormidos" ? filtrados.length : null,
      claseA: filtro === "clase-a" ? filtrados.length : null,
    },
    filtro,
    categoria,
  };
}

/**
 * Lee el catálogo paginando en BD para las vistas diarias (`todos`, `agotados`)
 * y acotando las consultas para filtros operativos sin cargar la torre de control
 * salvo en los filtros que dependen de historial de ventas (`dormidos`, `clase-a`).
 */
export async function listarCatalogoProductos(
  opciones: OpcionesLista = { pagina: 1, tamano: TAMANO_PAGINA_DEFECTO, q: "" },
  filtroCrudo = "",
  categoriaCruda = "",
): Promise<ResultadoCatalogoProductos> {
  const supabase = await createClient();
  const filtro = normalizarFiltro(filtroCrudo);
  const categoria = normalizarCategoria(categoriaCruda);
  const q = limpiarBusqueda(opciones.q);

  if (filtro === "todos" || filtro === "agotados") {
    return listarPaginaDirecta(supabase, opciones, filtro, q, categoria);
  }
  if (filtro === "bajo-minimo") {
    return listarPorBajoMinimo(supabase, opciones, q, categoria);
  }
  if (filtro === "alerta-margen") {
    return listarPorAlertaMargen(supabase, opciones, q, categoria);
  }
  return listarPorTorre(supabase, opciones, filtro, q, categoria);
}

function puedeEscribir(rol: string | null): boolean {
  return rol === "admin" || rol === "contador";
}

function centesimasCantidad(valor: number): number {
  return Math.round(valor * 100);
}

function tieneHastaDosDecimales(valor: number): boolean {
  return Number.isFinite(valor) && Math.abs(valor * 100 - centesimasCantidad(valor)) < 0.000001;
}

function cantidadCatalogoSchema(campo: "mínimo" | "máximo") {
  return z
    .number()
    .refine(Number.isFinite, `El ${campo} debe ser un número válido.`)
    .min(0, `El ${campo} no puede ser negativo.`)
    .refine(tieneHastaDosDecimales, `El ${campo} debe tener máximo 2 decimales.`);
}

const cambioMinimoSchema = z
  .object({
    productoId: z.uuid("El producto no es válido."),
    almacenId: z.uuid("El almacén no es válido."),
    minimo: cantidadCatalogoSchema("mínimo"),
    maximo: cantidadCatalogoSchema("máximo").nullable(),
  })
  .superRefine((cambio, ctx) => {
    if (cambio.maximo !== null && centesimasCantidad(cambio.maximo) < centesimasCantidad(cambio.minimo)) {
      ctx.addIssue({ code: "custom", message: "El máximo no puede ser menor que el mínimo.", path: ["maximo"] });
    }
  });

const cambiosMinimosSchema = z.array(cambioMinimoSchema).max(200, "No puedes guardar más de 200 filas a la vez.");

function mensajeValidacionMinimos(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Revisa los mínimos y máximos.";
}

function cantidadDesdeCentesimas(centavos: number): number {
  return centavos / 100;
}

/** Guarda solo mínimos/máximos por almacén; nunca envía `almacen_id` de primer nivel. */
export async function guardarMinimosCatalogo(
  cambios: CambioMinimoCatalogo[],
): Promise<ResultadoGuardarMinimosCatalogo> {
  if (!puedeEscribir(await getRol())) {
    return { ok: false, error: "No tienes permiso para editar mínimos de inventario." };
  }

  const parseo = cambiosMinimosSchema.safeParse(cambios);
  if (!parseo.success) return { ok: false, error: mensajeValidacionMinimos(parseo.error) };
  if (parseo.data.length === 0) return { ok: true, actualizados: 0 };

  const supabase = await createClient();
  let actualizados = 0;

  for (const item of parseo.data) {
    const { error } = await supabase.rpc("actualizar_producto", {
      p_id: item.productoId,
      p: {
        existencias: [
          {
            almacen_id: item.almacenId,
            minimo: cantidadDesdeCentesimas(centesimasCantidad(item.minimo)),
            maximo: item.maximo === null ? null : cantidadDesdeCentesimas(centesimasCantidad(item.maximo)),
          },
        ],
      },
    });

    if (error) return { ok: false, error: mensajeErrorRpc(error) };
    actualizados += 1;
  }

  revalidatePath("/dashboard/productos");
  revalidatePath("/dashboard/inventario");
  return { ok: true, actualizados };
}
