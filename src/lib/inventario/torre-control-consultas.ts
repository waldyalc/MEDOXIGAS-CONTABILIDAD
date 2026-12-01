import { valorACentavos } from "@/lib/facturacion/calculo";
import { mensajeErrorRpc } from "@/lib/facturacion/errores";
import { aNumero, hoyRD } from "@/lib/facturacion/formato";
import { paginarConsulta } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";

import {
  type CompraTorreEntrada,
  calcularTorreControl,
  type OpcionesTorreControl,
  restarDias,
  type TorreControl,
  type VentaTorreEntrada,
} from "./torre-control";

export const DIAS_HISTORIA_TORRE_CONTROL = 120;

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

interface FacturaVentaEmbebida {
  fecha: string;
  estado: string;
}

interface LineaVentaFila {
  producto_id: string | null;
  cantidad: number;
  factor_base: number;
  subtotal: number;
  costo_unitario: number;
  facturas: FacturaVentaEmbebida;
}

interface FacturaCompraEmbebida {
  fecha: string;
  estado: string;
}

interface LineaCompraFila {
  producto_id: string | null;
  cantidad: number;
  factor_base: number;
  costo: number;
  facturas_proveedor: FacturaCompraEmbebida;
}

interface ErrorConsulta {
  message: string;
}

function lanzarSiError(error: ErrorConsulta | null): void {
  if (error) throw new Error(mensajeErrorRpc(error));
}

function centavosDb(valor: number): number {
  return valorACentavos(aNumero(valor));
}

/**
 * Carga el histórico mínimo de la torre: 120 días cubren la ventana operativa
 * de 60 días más sus 60 días anteriores para tendencia. Las líneas entran por
 * joins `!inner`, así las facturas anuladas y las fechas se filtran en servidor.
 */
export async function obtenerTorreControl(
  fechaCorte = hoyRD(),
  opciones: OpcionesTorreControl = {},
): Promise<TorreControl> {
  const supabase = await createClient();
  const fechaDesde = restarDias(fechaCorte, DIAS_HISTORIA_TORRE_CONTROL - 1);

  const [productosRes, existenciasRes, categoriasRes, ventasRes, comprasRes] = await Promise.all([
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
    paginarConsulta((inicio, fin) =>
      supabase
        .from("factura_lineas")
        .select("producto_id, cantidad, factor_base, subtotal, costo_unitario, facturas!inner(fecha, estado)")
        .neq("facturas.estado", "anulada")
        .gte("facturas.fecha", fechaDesde)
        .lte("facturas.fecha", fechaCorte)
        .order("id")
        .range(inicio, fin)
        .returns<LineaVentaFila[]>(),
    ),
    paginarConsulta((inicio, fin) =>
      supabase
        .from("facturas_proveedor_lineas")
        .select("producto_id, cantidad, factor_base, costo, facturas_proveedor!inner(fecha, estado)")
        .neq("facturas_proveedor.estado", "anulada")
        .gte("facturas_proveedor.fecha", fechaDesde)
        .lte("facturas_proveedor.fecha", fechaCorte)
        .order("id")
        .range(inicio, fin)
        .returns<LineaCompraFila[]>(),
    ),
  ]);

  lanzarSiError(productosRes.error);
  lanzarSiError(existenciasRes.error);
  lanzarSiError(categoriasRes.error);
  lanzarSiError(ventasRes.error);
  lanzarSiError(comprasRes.error);

  const ventas: VentaTorreEntrada[] = [];
  for (const linea of ventasRes.data ?? []) {
    if (!linea.producto_id) continue;
    ventas.push({
      productoId: linea.producto_id,
      fecha: linea.facturas.fecha,
      cantidad: aNumero(linea.cantidad),
      factorBase: aNumero(linea.factor_base) || 1,
      subtotalCentavos: centavosDb(linea.subtotal),
      costoUnitarioCentavos: centavosDb(linea.costo_unitario),
    });
  }

  const compras: CompraTorreEntrada[] = [];
  for (const linea of comprasRes.data ?? []) {
    if (!linea.producto_id) continue;
    compras.push({
      productoId: linea.producto_id,
      fecha: linea.facturas_proveedor.fecha,
      cantidad: aNumero(linea.cantidad),
      factorBase: aNumero(linea.factor_base) || 1,
      costoUnitarioCentavos: centavosDb(linea.costo),
    });
  }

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
