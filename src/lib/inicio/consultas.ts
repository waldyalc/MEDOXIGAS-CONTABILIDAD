import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";

import type {
  DistribucionGastos,
  FlujoTransacciones,
  GastoParticipacion,
  PuntoFlujo,
  TopCliente,
  TopProducto,
} from "./calculos";

export interface GrupoCartera {
  monto: number;
  documentos: number;
}

export interface CarteraResumen {
  total: number;
  vigentes: GrupoCartera;
  vencidas: GrupoCartera;
}

export interface PuntoSerieVentas {
  etiqueta: string;
  actual: number;
  anterior: number;
}

export interface VentasResumen {
  total: number;
  anterior: number;
  variacion: number | null;
  serie: PuntoSerieVentas[];
}

export interface ResumenNegocio {
  desde: string;
  hasta: string;
  es_diario: boolean;
  cxc: CarteraResumen;
  cxp: CarteraResumen;
  impuestos_venta: number;
  productos_vendidos: number;
  devoluciones_clientes: number;
  clientes_con_ventas: number;
  ventas: VentasResumen;
}

export interface RespuestaResumen {
  resumen: ResumenNegocio | null;
  error: string | null;
}

/**
 * Una sola llamada a `dashboard_resumen` por request: `cache()` la comparte
 * entre las tarjetas y la gráfica aunque cada bloque tenga su propio Suspense.
 */
export const obtenerResumenNegocio = cache(async (desde: string, hasta: string): Promise<RespuestaResumen> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard_resumen", { p_desde: desde, p_hasta: hasta });

  if (error) return { resumen: null, error: error.message };
  return { resumen: data as unknown as ResumenNegocio, error: null };
});

export interface DatosWidgets {
  flujo: FlujoTransacciones;
  gastos: DistribucionGastos;
}

export interface RespuestaWidgets {
  datos: DatosWidgets | null;
  error: string | null;
}

type ObjetoJson = { [key: string]: Json | undefined };

function esObjetoJson(valor: Json | undefined): valor is ObjetoJson {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esNumero(valor: Json | undefined): valor is number {
  return typeof valor === "number" && Number.isFinite(valor);
}

function esNumeroONulo(valor: Json | undefined): valor is number | null {
  return valor === null || esNumero(valor);
}

function esTexto(valor: Json | undefined): valor is string {
  return typeof valor === "string";
}

function esTextoONulo(valor: Json | undefined): valor is string | null {
  return valor === null || esTexto(valor);
}

function parsearLista<T>(valor: Json | undefined, parsear: (item: Json) => T | null): T[] | null {
  if (!Array.isArray(valor)) return null;

  const resultado: T[] = [];
  for (const item of valor) {
    const parseado = parsear(item);
    if (parseado == null) return null;
    resultado.push(parseado);
  }
  return resultado;
}

function parsearPuntoFlujo(valor: Json): PuntoFlujo | null {
  if (!esObjetoJson(valor)) return null;
  const fecha = valor.fecha;
  const ingresos = valor.ingresos;
  const egresos = valor.egresos;
  if (!esTexto(fecha) || !esNumero(ingresos) || !esNumero(egresos)) return null;
  return { fecha, ingresos, egresos };
}

function parsearGasto(valor: Json): GastoParticipacion | null {
  if (!esObjetoJson(valor)) return null;
  const nombre = valor.nombre;
  const monto = valor.valor;
  const participacion = valor.participacion;
  if (!esTexto(nombre) || !esNumero(monto) || !esNumero(participacion)) return null;
  return { nombre, valor: monto, participacion };
}

/**
 * Valida el JSON camelCase de `dashboard_widgets_flujo_gastos` antes de
 * entregarlo a la UI. Los montos ya vienen en centavos desde la RPC.
 */
export function parsearDatosWidgets(data: Json): DatosWidgets | null {
  if (!esObjetoJson(data)) return null;

  const flujoValor = data.flujo;
  const gastosValor = data.gastos;
  if (!esObjetoJson(flujoValor) || !esObjetoJson(gastosValor)) return null;

  const puntos = parsearLista(flujoValor.puntos, parsearPuntoFlujo);
  const items = parsearLista(gastosValor.items, parsearGasto);
  if (puntos == null || items == null) return null;

  const totalIngresos = flujoValor.totalIngresos;
  const totalEgresos = flujoValor.totalEgresos;
  const variacionIngresos = flujoValor.variacionIngresos;
  const variacionEgresos = flujoValor.variacionEgresos;
  const totalGastos = gastosValor.total;
  if (
    !esNumero(totalIngresos) ||
    !esNumero(totalEgresos) ||
    !esNumeroONulo(variacionIngresos) ||
    !esNumeroONulo(variacionEgresos) ||
    !esNumero(totalGastos)
  ) {
    return null;
  }

  return {
    flujo: { puntos, totalIngresos, totalEgresos, variacionIngresos, variacionEgresos },
    gastos: { items, total: totalGastos },
  };
}

/**
 * Flujo de transacciones y distribución de gastos calculados en Postgres en
 * una sola llamada; si la RPC falla o cambia de forma, la UI recibe error.
 */
export const obtenerDatosWidgets = cache(async (desde: string, hasta: string): Promise<RespuestaWidgets> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard_widgets_flujo_gastos", {
    p_desde: desde,
    p_hasta: hasta,
  });

  if (error) return { datos: null, error: error.message };

  const datos = parsearDatosWidgets(data);
  if (datos == null) {
    return { datos: null, error: "La respuesta de dashboard_widgets_flujo_gastos no tiene la estructura esperada." };
  }

  return { datos, error: null };
});

export interface TopVentas {
  productos: TopProducto[];
  clientes: TopCliente[];
}

export interface RespuestaTopVentas {
  top: TopVentas | null;
  error: string | null;
}

/**
 * Valida el JSON camelCase de `dashboard_top_ventas`. Los montos ya vienen en
 * centavos y `items` conserva las unidades vendidas como número decimal.
 */
export function parsearTopVentas(data: Json): TopVentas | null {
  if (!esObjetoJson(data)) return null;

  const productosValor = data.productos;
  const clientesValor = data.clientes;
  if (!Array.isArray(productosValor) || !Array.isArray(clientesValor)) return null;

  const productos: TopProducto[] = [];
  for (const productoValor of productosValor) {
    if (!esObjetoJson(productoValor)) return null;
    const nombre = productoValor.nombre;
    const referencia = productoValor.referencia;
    const items = productoValor.items;
    const total = productoValor.total;
    if (!esTexto(nombre) || !esTextoONulo(referencia) || !esNumero(items) || !esNumero(total)) return null;
    productos.push({ nombre, referencia, items, total });
  }

  const clientes: TopCliente[] = [];
  for (const clienteValor of clientesValor) {
    if (!esObjetoJson(clienteValor)) return null;
    const nombre = clienteValor.nombre;
    const documentos = clienteValor.documentos;
    const total = clienteValor.total;
    if (!esTexto(nombre) || !esNumero(documentos) || !esNumero(total)) return null;
    clientes.push({ nombre, documentos, total });
  }

  return { productos, clientes };
}

/**
 * Top 5 de productos y de clientes del período calculado en Postgres: mismas
 * facturas que la gráfica de ventas (no anuladas, totales con impuestos).
 */
export const obtenerTopVentas = cache(async (desde: string, hasta: string): Promise<RespuestaTopVentas> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dashboard_top_ventas", { p_desde: desde, p_hasta: hasta });

  if (error) return { top: null, error: error.message };

  const top = parsearTopVentas(data);
  if (top == null) {
    return { top: null, error: "La respuesta de dashboard_top_ventas no tiene la estructura esperada." };
  }

  return { top, error: null };
});
