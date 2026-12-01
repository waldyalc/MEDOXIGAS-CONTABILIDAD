"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { getRol } from "@/lib/auth/rol";
import { valorACentavos } from "@/lib/facturacion/calculo";
import { mensajeErrorRpc } from "@/lib/facturacion/errores";
import type { PrecioLista } from "@/lib/inventario/tipos";
import type { ClaseAbc, TorreControl } from "@/lib/inventario/torre-control";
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
  bajoMinimo: number;
  alertaMargen: number;
  dormidos: number;
  claseA: number;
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

function enriquecerConTorre(producto: ProductoBaseCatalogo, referencias: ReferenciasTorre): ProductoCatalogo {
  const margenTorre = referencias.alertasMargen.get(producto.id);
  const margen = margenTorre ?? margenPctDesdeCentesimas(margenCentesimas(producto.precio, producto.costo));

  return {
    ...producto,
    precios: [],
    inventario: {
      almacenId: null,
      minimo: null,
      maximo: null,
      claseAbc: producto.activo ? (referencias.abc.get(producto.id) ?? null) : null,
      margenPct: margen,
      estadoStock: estadoStockCatalogo(producto, referencias),
      alertaMargen: referencias.alertasMargen.has(producto.id),
      dormido: referencias.dormidos.has(producto.id),
    },
  };
}

function cumpleFiltro(producto: ProductoCatalogo, filtro: FiltroCatalogoProductos): boolean {
  if (filtro === "agotados") return producto.inventario.estadoStock === "agotado";
  if (filtro === "bajo-minimo") return producto.inventario.estadoStock === "bajo-minimo";
  if (filtro === "alerta-margen") return producto.inventario.alertaMargen;
  if (filtro === "dormidos") return producto.inventario.dormido;
  if (filtro === "clase-a") return producto.inventario.claseAbc === "A";
  return true;
}

function contarFiltros(productos: readonly ProductoCatalogo[]): ContadoresCatalogoProductos {
  return {
    todos: productos.length,
    agotados: productos.filter((producto) => producto.inventario.estadoStock === "agotado").length,
    bajoMinimo: productos.filter((producto) => producto.inventario.estadoStock === "bajo-minimo").length,
    alertaMargen: productos.filter((producto) => producto.inventario.alertaMargen).length,
    dormidos: productos.filter((producto) => producto.inventario.dormido).length,
    claseA: productos.filter((producto) => producto.inventario.claseAbc === "A").length,
  };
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

    const existencia = existenciaPrincipal(producto, existencias, almacenPrincipal);
    return {
      ...conPrecios,
      inventario: {
        ...conPrecios.inventario,
        almacenId: existencia.almacenId,
        minimo: existencia.fila?.minimo ?? 0,
        maximo: existencia.fila?.maximo ?? null,
      },
    };
  });
}

/** Lee el catálogo, calcula las señales operativas y pagina después del filtro rápido. */
export async function listarCatalogoProductos(
  opciones: OpcionesLista = { pagina: 1, tamano: TAMANO_PAGINA_DEFECTO, q: "" },
  filtroCrudo = "",
  categoriaCruda = "",
): Promise<ResultadoCatalogoProductos> {
  const supabase = await createClient();
  const filtro = normalizarFiltro(filtroCrudo);
  const categoria = normalizarCategoria(categoriaCruda);
  const q = limpiarBusqueda(opciones.q);

  const [productosRes, torre] = await Promise.all([
    paginarConsultaCatalogo(supabase, q, categoria),
    obtenerTorreControl(),
  ]);

  lanzarSiError(productosRes.error);

  const referencias = prepararReferenciasTorre(torre);
  const enriquecidos = (productosRes.data ?? []).map((producto) => enriquecerConTorre(producto, referencias));
  const contadores = contarFiltros(enriquecidos);
  const filtrados = enriquecidos.filter((producto) => cumpleFiltro(producto, filtro));
  const resumen = resumirPagina(opciones.pagina, opciones.tamano, filtrados.length);
  const inicio = (resumen.pagina - 1) * opciones.tamano;
  const visibles = filtrados.slice(inicio, inicio + opciones.tamano);

  return {
    filas: await completarFilasVisibles(supabase, visibles),
    resumen,
    contadores,
    filtro,
    categoria,
  };
}

function paginarConsultaCatalogo(supabase: ClienteSupabase, q: string, categoria: string) {
  return paginarConsulta((inicio, fin) => {
    let consulta = supabase.from("productos").select(CAMPOS_PRODUCTO);

    if (q) {
      const patron = patronIlike(q);
      consulta = consulta.or(`nombre.ilike.${patron},referencia.ilike.${patron}`);
    }
    if (categoria === SIN_CATEGORIA) consulta = consulta.is("categoria_id", null);
    else if (categoria) consulta = consulta.eq("categoria_id", categoria);

    return consulta.order("nombre").order("id").range(inicio, fin).returns<ProductoBaseCatalogo[]>();
  });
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
