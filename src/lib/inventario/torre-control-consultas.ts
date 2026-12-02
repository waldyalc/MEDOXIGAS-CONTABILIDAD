import { z } from "zod";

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

interface ErrorConsulta {
  message: string;
}

type ClienteSupabase = Awaited<ReturnType<typeof createClient>>;

const ventaAgregadaRpcSchema = z.object({
  producto_id: z.string(),
  fecha: z.string(),
  cantidad_base_con_costo: z.number(),
  subtotal_centavos_con_costo: z.number(),
  costo_total_centavos_con_costo: z.number(),
  cantidad_base_sin_costo: z.number(),
  subtotal_centavos_sin_costo: z.number(),
});

const compraRelevanteRpcSchema = z.object({
  producto_id: z.string(),
  fecha: z.string(),
  creado_en: z.string(),
  orden_linea: z.number(),
  cantidad: z.number(),
  factor_base: z.number(),
  costo_unitario_centavos: z.number(),
});

const agregadosTorreRpcSchema = z.object({
  ventas: z.array(ventaAgregadaRpcSchema),
  compras: z.array(compraRelevanteRpcSchema),
});

type VentaAgregadaRpc = z.infer<typeof ventaAgregadaRpcSchema>;
type CompraRelevanteRpc = z.infer<typeof compraRelevanteRpcSchema>;
type AgregadosTorreRpc = z.infer<typeof agregadosTorreRpcSchema>;

function lanzarSiError(error: ErrorConsulta | null): void {
  if (error) throw new Error(mensajeErrorRpc(error));
}

function centavosDb(valor: number): number {
  return valorACentavos(aNumero(valor));
}

function centavosRpc(valor: number): number {
  return Number.isFinite(valor) && valor > 0 ? Math.round(valor) : 0;
}

function parsearAgregadosTorre(data: unknown): AgregadosTorreRpc {
  const parseo = agregadosTorreRpcSchema.safeParse(data);
  if (!parseo.success) throw new Error("Respuesta inválida de inventario_torre_control_agregados");
  return parseo.data;
}

/**
 * Mapping jsonb -> entrada de `calcularTorreControl`:
 *
 * · Ventas: la RPC devuelve un solo bucket por producto/día, pero separa las
 *   sumas de líneas con costo y sin costo. Cada sub-bucket se entrega al motor
 *   como una venta agregada de `cantidad = 1` y `factorBase = cantidad_base`;
 *   en el bucket con costo, `costoUnitarioCentavos` es el costo total ya
 *   redondeado línea por línea. Esa separación preserva el comportamiento no
 *   lineal del ABC: una línea con costo total cero usa su subtotal como
 *   respaldo, mientras una línea costeada usa costo.
 * · Compras: la RPC devuelve solo las dos compras válidas más recientes por
 *   producto. Se conservan cantidad, factor y costo unitario sin agregar
 *   porque el motor solo compara la última compra contra la anterior.
 */
function mapearVentasAgregadas(ventas: readonly VentaAgregadaRpc[]): VentaTorreEntrada[] {
  const salida: VentaTorreEntrada[] = [];
  for (const venta of ventas) {
    if (venta.cantidad_base_con_costo > 0) {
      salida.push({
        productoId: venta.producto_id,
        fecha: venta.fecha,
        cantidad: 1,
        factorBase: venta.cantidad_base_con_costo,
        subtotalCentavos: centavosRpc(venta.subtotal_centavos_con_costo),
        costoUnitarioCentavos: centavosRpc(venta.costo_total_centavos_con_costo),
      });
    }
    if (venta.cantidad_base_sin_costo > 0) {
      salida.push({
        productoId: venta.producto_id,
        fecha: venta.fecha,
        cantidad: 1,
        factorBase: venta.cantidad_base_sin_costo,
        subtotalCentavos: centavosRpc(venta.subtotal_centavos_sin_costo),
        costoUnitarioCentavos: 0,
      });
    }
  }
  return salida;
}

function mapearComprasRelevantes(compras: readonly CompraRelevanteRpc[]): CompraTorreEntrada[] {
  return compras.map((compra) => ({
    productoId: compra.producto_id,
    fecha: compra.fecha,
    creadoEn: compra.creado_en,
    ordenLinea: compra.orden_linea,
    cantidad: compra.cantidad,
    factorBase: compra.factor_base || 1,
    costoUnitarioCentavos: centavosRpc(compra.costo_unitario_centavos),
  }));
}

async function cargarAgregadosPeriodo(
  cliente: ClienteSupabase,
  fechaDesde: string,
  fechaCorte: string,
): Promise<AgregadosTorreRpc> {
  const { data, error } = await cliente.rpc("inventario_torre_control_agregados", {
    p_fecha_desde: fechaDesde,
    p_fecha_corte: fechaCorte,
  });
  lanzarSiError(error);
  return parsearAgregadosTorre(data);
}

/**
 * Carga el histórico mínimo de la torre. Productos, existencias y categorías
 * siguen paginándose porque el motor los necesita completos; ventas y compras
 * llegan pre-agregadas/recortadas por la RPC en una sola llamada.
 */
export async function obtenerTorreControl(
  fechaCorte = hoyRD(),
  opciones: OpcionesTorreControl = {},
): Promise<TorreControl> {
  const supabase = await createClient();
  const diasHistoria = calcularDiasHistoriaTorre(opciones);
  const fechaDesde = restarDias(fechaCorte, diasHistoria - 1);

  const [productosRes, existenciasRes, categoriasRes, agregados] = await Promise.all([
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
    cargarAgregadosPeriodo(supabase, fechaDesde, fechaCorte),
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
      ventas: mapearVentasAgregadas(agregados.ventas),
      compras: mapearComprasRelevantes(agregados.compras),
    },
    opciones,
  );
}
