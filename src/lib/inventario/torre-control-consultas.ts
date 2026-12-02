import { valorACentavos } from "@/lib/facturacion/calculo";
import { mensajeErrorRpc } from "@/lib/facturacion/errores";
import { aNumero, hoyRD } from "@/lib/facturacion/formato";
import { paginarConsulta } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";

import {
  type CompraTorreEntrada,
  calcularDiasHistoriaTorre,
  calcularTorreControl,
  DIAS_HISTORIA_TORRE_CONTROL,
  type OpcionesTorreControl,
  restarDias,
  type TorreControl,
  type VentaTorreEntrada,
} from "./torre-control";

export { DIAS_HISTORIA_TORRE_CONTROL };

interface ProductoFila {
  id: string;
  nombre: string;
  referencia: string | null;
  categoria_id: string | null;
  activo: boolean;
  inventariable: boolean;
  precio: number;
  costo: number;
  cantidad: number;
  unidad_medida: string;
  creado_en: string;
}

interface ExistenciaFila {
  producto_id: string;
  almacen_id: string;
  cantidad: number;
  minimo: number;
  maximo: number | null;
}

interface CategoriaFila {
  id: string;
  nombre: string;
}

interface FacturaVentaResumen {
  id: string;
  fecha: string;
}

interface LineaVentaFila {
  factura_id: string;
  producto_id: string | null;
  cantidad: number;
  factor_base: number;
  subtotal: number;
  costo_unitario: number;
}

interface FacturaCompraResumen {
  id: string;
  fecha: string;
  creado_en: string;
}

interface LineaCompraFila {
  factura_proveedor_id: string;
  producto_id: string | null;
  cantidad: number;
  factor_base: number;
  costo: number;
  orden: number;
}

interface ErrorConsulta {
  message: string;
}

type ClienteSupabase = Awaited<ReturnType<typeof createClient>>;

const LOTE_DOCUMENTOS_IDS = 150;
const CONCURRENCIA_LOTES = 6;

function lanzarSiError(error: ErrorConsulta | null): void {
  if (error) throw new Error(mensajeErrorRpc(error));
}

function centavosDb(valor: number): number {
  return valorACentavos(aNumero(valor));
}

function dividirEnLotes<T>(items: readonly T[], tamano: number): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < items.length; i += tamano) lotes.push(items.slice(i, i + tamano));
  return lotes;
}

async function ejecutarConConcurrencia<T, R>(
  items: readonly T[],
  limite: number,
  tarea: (item: T) => Promise<R>,
): Promise<R[]> {
  const resultados: R[] = [];
  let indice = 0;

  async function trabajador() {
    while (indice < items.length) {
      const actual = indice;
      indice += 1;
      const item = items[actual];
      if (item === undefined) break;
      resultados[actual] = await tarea(item);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limite, items.length) }, () => trabajador()));
  return resultados;
}

async function cargarVentasPeriodo(
  supabase: ClienteSupabase,
  fechaDesde: string,
  fechaCorte: string,
): Promise<VentaTorreEntrada[]> {
  const facturasRes = await paginarConsulta((inicio, fin) =>
    supabase
      .from("facturas")
      .select("id, fecha")
      .neq("estado", "anulada")
      .gte("fecha", fechaDesde)
      .lte("fecha", fechaCorte)
      .order("fecha")
      .order("id")
      .range(inicio, fin)
      .returns<FacturaVentaResumen[]>(),
  );
  lanzarSiError(facturasRes.error);

  const facturas = facturasRes.data ?? [];
  if (facturas.length === 0) return [];

  const fechaPorFactura = new Map(facturas.map((factura) => [factura.id, factura.fecha]));
  const lotes = dividirEnLotes(
    facturas.map((factura) => factura.id),
    LOTE_DOCUMENTOS_IDS,
  );

  const lineasPorLote = await ejecutarConConcurrencia(lotes, CONCURRENCIA_LOTES, async (ids) => {
    const res = await paginarConsulta((inicio, fin) =>
      supabase
        .from("factura_lineas")
        .select("factura_id, producto_id, cantidad, factor_base, subtotal, costo_unitario")
        .in("factura_id", ids)
        .order("id")
        .range(inicio, fin)
        .returns<LineaVentaFila[]>(),
    );
    lanzarSiError(res.error);
    return res.data ?? [];
  });

  const ventas: VentaTorreEntrada[] = [];
  for (const grupo of lineasPorLote) {
    for (const linea of grupo) {
      if (!linea.producto_id) continue;
      const fecha = fechaPorFactura.get(linea.factura_id);
      if (!fecha) continue;
      ventas.push({
        productoId: linea.producto_id,
        fecha,
        cantidad: aNumero(linea.cantidad),
        factorBase: aNumero(linea.factor_base) || 1,
        subtotalCentavos: centavosDb(linea.subtotal),
        costoUnitarioCentavos: centavosDb(linea.costo_unitario),
      });
    }
  }

  return ventas;
}

async function cargarComprasPeriodo(
  supabase: ClienteSupabase,
  fechaDesde: string,
  fechaCorte: string,
): Promise<CompraTorreEntrada[]> {
  const facturasRes = await paginarConsulta((inicio, fin) =>
    supabase
      .from("facturas_proveedor")
      .select("id, fecha, creado_en")
      .neq("estado", "anulada")
      .gte("fecha", fechaDesde)
      .lte("fecha", fechaCorte)
      .order("fecha")
      .order("id")
      .range(inicio, fin)
      .returns<FacturaCompraResumen[]>(),
  );
  lanzarSiError(facturasRes.error);

  const facturas = facturasRes.data ?? [];
  if (facturas.length === 0) return [];

  const metaPorFactura = new Map(facturas.map((factura) => [factura.id, factura]));
  const lotes = dividirEnLotes(
    facturas.map((factura) => factura.id),
    LOTE_DOCUMENTOS_IDS,
  );

  const lineasPorLote = await ejecutarConConcurrencia(lotes, CONCURRENCIA_LOTES, async (ids) => {
    const res = await paginarConsulta((inicio, fin) =>
      supabase
        .from("facturas_proveedor_lineas")
        .select("factura_proveedor_id, producto_id, cantidad, factor_base, costo, orden")
        .in("factura_proveedor_id", ids)
        .order("id")
        .range(inicio, fin)
        .returns<LineaCompraFila[]>(),
    );
    lanzarSiError(res.error);
    return res.data ?? [];
  });

  const compras: CompraTorreEntrada[] = [];
  for (const grupo of lineasPorLote) {
    for (const linea of grupo) {
      if (!linea.producto_id) continue;
      const factura = metaPorFactura.get(linea.factura_proveedor_id);
      if (!factura) continue;
      compras.push({
        productoId: linea.producto_id,
        fecha: factura.fecha,
        creadoEn: factura.creado_en,
        ordenLinea: aNumero(linea.orden),
        cantidad: aNumero(linea.cantidad),
        factorBase: aNumero(linea.factor_base) || 1,
        costoUnitarioCentavos: centavosDb(linea.costo),
      });
    }
  }

  return compras;
}

/**
 * Carga el histórico mínimo de la torre en dos pasos indexados (`facturas` por
 * fecha -> `factura_lineas` por `factura_id`) para evitar escaneos completos y
 * timeouts en tablas grandes.
 */
export async function obtenerTorreControl(
  fechaCorte = hoyRD(),
  opciones: OpcionesTorreControl = {},
): Promise<TorreControl> {
  const supabase = await createClient();
  const diasHistoria = calcularDiasHistoriaTorre(opciones);
  const fechaDesde = restarDias(fechaCorte, diasHistoria - 1);

  const [productosRes, existenciasRes, categoriasRes, ventas, compras] = await Promise.all([
    paginarConsulta((inicio, fin) =>
      supabase
        .from("productos")
        .select(
          "id, nombre, referencia, categoria_id, activo, inventariable, precio, costo, cantidad, unidad_medida, creado_en",
        )
        .eq("activo", true)
        .order("nombre")
        .order("id")
        .range(inicio, fin)
        .returns<ProductoFila[]>(),
    ),
    paginarConsulta((inicio, fin) =>
      supabase
        .from("existencias")
        .select("producto_id, almacen_id, cantidad, minimo, maximo")
        .order("producto_id")
        .order("almacen_id")
        .range(inicio, fin)
        .returns<ExistenciaFila[]>(),
    ),
    paginarConsulta((inicio, fin) =>
      supabase
        .from("categorias_productos")
        .select("id, nombre")
        .order("id")
        .range(inicio, fin)
        .returns<CategoriaFila[]>(),
    ),
    cargarVentasPeriodo(supabase, fechaDesde, fechaCorte),
    cargarComprasPeriodo(supabase, fechaDesde, fechaCorte),
  ]);

  lanzarSiError(productosRes.error);
  lanzarSiError(existenciasRes.error);
  lanzarSiError(categoriasRes.error);

  return calcularTorreControl(
    {
      fechaCorte,
      productos: (productosRes.data ?? []).map((producto) => ({
        id: producto.id,
        nombre: producto.nombre,
        referencia: producto.referencia,
        categoriaId: producto.categoria_id,
        activo: producto.activo,
        inventariable: producto.inventariable,
        cantidad: aNumero(producto.cantidad),
        precioCentavos: centavosDb(producto.precio),
        costoCentavos: centavosDb(producto.costo),
        unidadMedida: producto.unidad_medida,
        creadoEn: producto.creado_en,
      })),
      existencias: (existenciasRes.data ?? []).map((existencia) => ({
        productoId: existencia.producto_id,
        cantidad: aNumero(existencia.cantidad),
        minimo: aNumero(existencia.minimo),
        maximo: existencia.maximo === null ? null : aNumero(existencia.maximo),
      })),
      categorias: (categoriasRes.data ?? []).map((categoria) => ({ id: categoria.id, nombre: categoria.nombre })),
      ventas,
      compras,
    },
    opciones,
  );
}
