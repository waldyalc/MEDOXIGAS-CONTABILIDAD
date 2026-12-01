import { centavosAValor, valorACentavos } from "@/lib/facturacion/calculo";
import { hoyRD } from "@/lib/facturacion/formato";

import type { MovimientoInventarioFicha } from "./ficha";
import type { FilaKardex, ResultadoKardex } from "./kardex";

export const DIAS_HISTORIA_VELOCIDAD = 90;
export const DIAS_PRODUCTO_DORMIDO = 90;
export const VENTAS_MINIMAS_PROYECCION = 3;

const MS_DIA = 24 * 60 * 60 * 1000;
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export type HorizonteProyeccion = 14 | 30 | 60;
export type EscenarioProyeccion = "sin-pedir" | "completar-max" | "medio-max";

export interface ProductoAnalitica {
  precio: number;
  costo: number;
  cantidad: number;
  inventariable: boolean;
}

export interface ExistenciaAnalitica {
  almacen_id: string;
  minimo: number;
  maximo: number | null;
}

export interface MargenRealProducto {
  precioCentavos: number;
  costoCentavos: number;
  gananciaCentavos: number;
  /** Centésimas de punto porcentual: 4000 = 40.00 %. */
  porcentajeCentesimas: number | null;
}

export interface RitmoVentasProducto {
  /** Unidades vendidas en la ventana medida, en centésimas de unidad. */
  ventasCentesimas: number;
  diasConStock: number;
  /** Centésimas de unidad por día; nunca un flotante de dinero. */
  ritmoDiarioCentesimas: number;
  ventasDocumentos: number;
  ultimaVenta: string | null;
  /** Si nunca vendió, es la cota desde el primer movimiento conocido. */
  diasSinVenta: number | null;
  historiaSuficiente: boolean;
}

export interface CoberturaInventario {
  ritmoDiarioCentesimas: number;
  minimoTotal: number;
  maximoTotal: number | null;
  /** Días con un decimal guardado como entero: 1000 = 100.0 días. */
  diasAlMinimoDecimas: number | null;
  diasAgotamientoDecimas: number | null;
  fechaMinimo: string | null;
  fechaAgotamiento: string | null;
  enOBajoMinimo: boolean;
  /** Centésimas de unidad que faltan para la suma de máximos definidos. */
  faltanteMaximoCentesimas: number | null;
}

export interface PuntoProyeccionStock {
  fecha: string;
  historial: number | null;
  proyeccion: number | null;
  minimo: number;
}

export interface CompraMargenProducto {
  documentoId: string;
  terceroId: string;
  terceroNombre: string;
  fecha: string;
  cantidadCentesimas: number;
  costoCentavos: number;
  margenCentesimas: number | null;
}

export interface ProveedorResumenProducto {
  terceroId: string;
  terceroNombre: string;
  fecha: string;
  costoCentavos: number;
  margenCentesimas: number | null;
  esMejorPrecio: boolean;
}

export interface MesRendimientoProducto {
  clave: string;
  etiqueta: string;
  cantidad: number;
}

export interface RendimientoComercialProducto {
  meses: MesRendimientoProducto[];
  unidades30: number;
  /** Estimación al precio sin ITBIS vigente, porque la ficha no trae precio histórico por línea. */
  facturado30Centavos: number;
  ganancia30Centavos: number;
  ultimaVenta: string | null;
  diasUltimaVenta: number | null;
  valorInventarioCentavos: number;
}

export interface AnaliticaProducto {
  margen: MargenRealProducto;
  ritmo: RitmoVentasProducto;
  cobertura: CoberturaInventario;
  rendimiento: RendimientoComercialProducto;
  comprasMargen: CompraMargenProducto[];
  proveedores: ProveedorResumenProducto[];
  dormido: boolean;
  capitalParadoCentavos: number;
}

interface MovimientoDia {
  ventasCentesimas: number;
  devolucionesCentesimas?: number;
  comprasCentesimas: number;
  existenciaFinCentesimas: number;
  maxExistenciaCentesimas?: number;
}

interface DiaInventario {
  fecha: string;
  ventasCentesimas: number;
  devolucionesCentesimas?: number;
  comprasCentesimas: number;
  existenciaInicioCentesimas: number;
  existenciaFinCentesimas: number;
  disponible: boolean;
}

function fechaUtc(fecha: string): number {
  const anio = Number(fecha.slice(0, 4));
  const mes = Number(fecha.slice(5, 7));
  const dia = Number(fecha.slice(8, 10));
  if (!anio || !mes || !dia) return Number.NaN;
  return Date.UTC(anio, mes - 1, dia);
}

function esFechaValida(fecha: string): boolean {
  return /^\d{4}-\d{2}-\d{2}/.test(fecha) && Number.isFinite(fechaUtc(fecha));
}

export function sumarDias(fecha: string, dias: number): string {
  return new Date(fechaUtc(fecha) + dias * MS_DIA).toISOString().slice(0, 10);
}

export function diferenciaDias(desde: string, hasta: string): number {
  return Math.round((fechaUtc(hasta) - fechaUtc(desde)) / MS_DIA);
}

function cantidadACentesimas(cantidad: number): number {
  return Number.isFinite(cantidad) ? Math.round(cantidad * 100) : 0;
}

function centesimasACantidad(centesimas: number): number {
  return Number((centesimas / 100).toFixed(2));
}

function margenCentesimas(precioCentavos: number, costoCentavos: number): number | null {
  if (precioCentavos <= 0) return null;
  return Math.round(((precioCentavos - costoCentavos) * 10000) / precioCentavos);
}

export function calcularMargenReal(producto: Pick<ProductoAnalitica, "precio" | "costo">): MargenRealProducto {
  const precioCentavos = valorACentavos(producto.precio);
  const costoCentavos = valorACentavos(producto.costo);

  return {
    precioCentavos,
    costoCentavos,
    gananciaCentavos: precioCentavos - costoCentavos,
    porcentajeCentesimas: margenCentesimas(precioCentavos, costoCentavos),
  };
}

function filasOrdenadas(filas: readonly FilaKardex[]): FilaKardex[] {
  return filas.filter((fila) => esFechaValida(fila.fecha)).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

function agruparPorDia(filas: readonly FilaKardex[]): Map<string, MovimientoDia> {
  const movimientos = new Map<string, MovimientoDia>();

  for (const fila of filas) {
    const fecha = fila.fecha.slice(0, 10);
    const fin = cantidadACentesimas(fila.existencia);
    const actual = movimientos.get(fecha) ?? {
      ventasCentesimas: 0,
      comprasCentesimas: 0,
      existenciaFinCentesimas: fin,
      maxExistenciaCentesimas: fin,
    };

    if (fila.tipo === "venta") actual.ventasCentesimas += cantidadACentesimas(fila.salida);
    if (fila.tipo === "compra") actual.comprasCentesimas += cantidadACentesimas(fila.entrada);
    actual.existenciaFinCentesimas = fin;
    actual.maxExistenciaCentesimas = Math.max(actual.maxExistenciaCentesimas ?? fin, fin);
    movimientos.set(fecha, actual);
  }

  return movimientos;
}

function existenciaAlInicio(kardex: ResultadoKardex, filas: readonly FilaKardex[], inicio: string): number {
  let existencia = cantidadACentesimas(kardex.existenciaInicial);

  for (const fila of filas) {
    if (fila.fecha.slice(0, 10) >= inicio) break;
    existencia = cantidadACentesimas(fila.existencia);
  }

  return existencia;
}

function movimientosRealesOrdenados(movimientos: readonly MovimientoInventarioFicha[]): MovimientoInventarioFicha[] {
  return movimientos
    .filter((mov) => !mov.esRecosteo && esFechaValida(mov.fecha))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creadoEn.localeCompare(b.creadoEn));
}

interface AnulacionesMovimientos {
  facturasAnuladas: Set<string>;
  notasCreditoAnuladas: Set<string>;
}

function indexarAnulaciones(reales: readonly MovimientoInventarioFicha[]): AnulacionesMovimientos {
  const facturasAnuladas = new Set<string>();
  const notasCreditoAnuladas = new Set<string>();

  for (const mov of reales) {
    if (mov.origenTipo !== "anulacion" || !mov.origenId) continue;
    if (mov.tipo === "entrada") facturasAnuladas.add(mov.origenId);
    else if (mov.tipo === "salida") notasCreditoAnuladas.add(mov.origenId);
  }

  return { facturasAnuladas, notasCreditoAnuladas };
}

function esVentaEfectiva(mov: MovimientoInventarioFicha, anulaciones: AnulacionesMovimientos): boolean {
  if (mov.origenTipo !== "factura" || mov.tipo !== "salida") return false;
  return !mov.origenId || !anulaciones.facturasAnuladas.has(mov.origenId);
}

function esDevolucionEfectiva(mov: MovimientoInventarioFicha, anulaciones: AnulacionesMovimientos): boolean {
  if (mov.origenTipo !== "nota_credito_venta" || mov.tipo !== "entrada") return false;
  return !mov.origenId || !anulaciones.notasCreditoAnuladas.has(mov.origenId);
}

function agruparMovimientosPorDia(
  reales: readonly MovimientoInventarioFicha[],
  anulaciones: AnulacionesMovimientos,
): Map<string, MovimientoDia> {
  const porDia = new Map<string, MovimientoDia>();

  for (const mov of reales) {
    const fecha = mov.fecha.slice(0, 10);
    const antes = cantidadACentesimas(mov.cantidadAntes);
    const despues = cantidadACentesimas(mov.cantidadDespues);
    const picoMov = Math.max(antes, despues);
    const actual = porDia.get(fecha) ?? {
      ventasCentesimas: 0,
      devolucionesCentesimas: 0,
      comprasCentesimas: 0,
      existenciaFinCentesimas: despues,
      maxExistenciaCentesimas: picoMov,
    };

    const cant = cantidadACentesimas(Math.abs(mov.cantidad));
    if (esVentaEfectiva(mov, anulaciones)) {
      actual.ventasCentesimas += cant;
    } else if (esDevolucionEfectiva(mov, anulaciones)) {
      actual.devolucionesCentesimas = (actual.devolucionesCentesimas ?? 0) + cant;
    }
    if (mov.tipo === "entrada" && cant > 0) actual.comprasCentesimas += cant;
    actual.existenciaFinCentesimas = despues;
    actual.maxExistenciaCentesimas = Math.max(actual.maxExistenciaCentesimas ?? picoMov, picoMov);
    porDia.set(fecha, actual);
  }

  return porDia;
}

function existenciaInicialMovimientos(reales: readonly MovimientoInventarioFicha[], inicio: string): number {
  let existencia = 0;
  let encontroAnterior = false;

  for (const mov of reales) {
    if (mov.fecha.slice(0, 10) >= inicio) {
      if (!encontroAnterior) existencia = cantidadACentesimas(mov.cantidadAntes);
      break;
    }
    existencia = cantidadACentesimas(mov.cantidadDespues);
    encontroAnterior = true;
  }

  return existencia;
}

function construirDiasDesdeMovimientos(
  movimientos: readonly MovimientoInventarioFicha[],
  inicio: string,
  hoy: string,
): DiaInventario[] {
  const reales = movimientosRealesOrdenados(movimientos);
  const anulaciones = indexarAnulaciones(reales);
  const porDia = agruparMovimientosPorDia(reales, anulaciones);
  let existencia = existenciaInicialMovimientos(reales, inicio);

  const dias: DiaInventario[] = [];
  for (let fecha = inicio; fecha <= hoy; fecha = sumarDias(fecha, 1)) {
    const movimiento = porDia.get(fecha);
    const inicioDia = existencia;
    const entradasCentesimas = movimiento?.comprasCentesimas ?? 0;

    if (movimiento) existencia = movimiento.existenciaFinCentesimas;

    const picoExistencia = Math.max(inicioDia, movimiento?.maxExistenciaCentesimas ?? inicioDia);

    dias.push({
      fecha,
      ventasCentesimas: movimiento?.ventasCentesimas ?? 0,
      devolucionesCentesimas: movimiento?.devolucionesCentesimas ?? 0,
      comprasCentesimas: entradasCentesimas,
      existenciaInicioCentesimas: inicioDia,
      existenciaFinCentesimas: existencia,
      disponible: picoExistencia > 0,
    });
  }

  return dias;
}

function filasLegacyPrevias(kardex: ResultadoKardex, reales: readonly MovimientoInventarioFicha[]): FilaKardex[] {
  const primeraFechaMov = reales[0]?.fecha.slice(0, 10);
  const origenesEnMovimientos = new Set(reales.map((mov) => mov.origenId).filter((id): id is string => Boolean(id)));
  const filas = filasOrdenadas(kardex.filas);
  if (!primeraFechaMov) return filas;

  return filas.filter(
    (fila) => fila.fecha.slice(0, 10) < primeraFechaMov && !origenesEnMovimientos.has(fila.documentoId),
  );
}

function construirDiasCombinados(
  kardex: ResultadoKardex,
  reales: readonly MovimientoInventarioFicha[],
  inicio: string,
  hoy: string,
): DiaInventario[] {
  const primeraFechaMov = reales[0]?.fecha.slice(0, 10);
  const legacy = filasLegacyPrevias(kardex, reales);
  if (!primeraFechaMov || legacy.length === 0) {
    return construirDiasDesdeMovimientos(reales, inicio, hoy);
  }

  const porDiaLegacy = agruparPorDia(legacy);
  const anulaciones = indexarAnulaciones(reales);
  const porDiaMov = agruparMovimientosPorDia(reales, anulaciones);
  const stockInicioMov = existenciaInicialMovimientos(reales, primeraFechaMov);
  let existencia =
    inicio < primeraFechaMov
      ? existenciaAlInicio(kardex, legacy, inicio)
      : existenciaInicialMovimientos(reales, inicio);

  const dias: DiaInventario[] = [];
  for (let fecha = inicio; fecha <= hoy; fecha = sumarDias(fecha, 1)) {
    const esTramoReal = fecha >= primeraFechaMov;
    const inicioDia = fecha === primeraFechaMov ? stockInicioMov : existencia;
    const movimiento = esTramoReal ? porDiaMov.get(fecha) : porDiaLegacy.get(fecha);
    const entradasCentesimas = movimiento?.comprasCentesimas ?? 0;

    existencia = movimiento ? movimiento.existenciaFinCentesimas : inicioDia;

    const picoExistencia = Math.max(inicioDia, movimiento?.maxExistenciaCentesimas ?? inicioDia);

    dias.push({
      fecha,
      ventasCentesimas: movimiento?.ventasCentesimas ?? 0,
      devolucionesCentesimas: movimiento?.devolucionesCentesimas ?? 0,
      comprasCentesimas: entradasCentesimas,
      existenciaInicioCentesimas: inicioDia,
      existenciaFinCentesimas: existencia,
      disponible: picoExistencia > 0,
    });
  }

  return dias;
}

function construirDiasInventario(
  kardex: ResultadoKardex,
  inicio: string,
  hoy: string,
  movimientosInventario?: readonly MovimientoInventarioFicha[],
): DiaInventario[] {
  const reales = movimientosInventario ? movimientosRealesOrdenados(movimientosInventario) : [];
  if (reales.length > 0) return construirDiasCombinados(kardex, reales, inicio, hoy);

  const filas = filasOrdenadas(kardex.filas);
  const movimientos = agruparPorDia(filas);
  const dias: DiaInventario[] = [];
  let existencia = existenciaAlInicio(kardex, filas, inicio);

  for (let fecha = inicio; fecha <= hoy; fecha = sumarDias(fecha, 1)) {
    const movimiento = movimientos.get(fecha);
    const inicioDia = existencia;
    const comprasCentesimas = movimiento?.comprasCentesimas ?? 0;

    if (movimiento) existencia = movimiento.existenciaFinCentesimas;

    const picoExistencia = Math.max(inicioDia, movimiento?.maxExistenciaCentesimas ?? inicioDia);

    dias.push({
      fecha,
      ventasCentesimas: movimiento?.ventasCentesimas ?? 0,
      comprasCentesimas,
      existenciaInicioCentesimas: inicioDia,
      existenciaFinCentesimas: existencia,
      disponible: picoExistencia > 0,
    });
  }

  return dias;
}

function fechaMayor(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a >= b ? a : b;
}

function fechaMenor(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a <= b ? a : b;
}

export function calcularRitmoVentas(
  kardex: ResultadoKardex,
  hoy = hoyRD(),
  movimientosInventario?: readonly MovimientoInventarioFicha[],
): RitmoVentasProducto {
  const inicio = sumarDias(hoy, -(DIAS_HISTORIA_VELOCIDAD - 1));
  const dias = construirDiasInventario(kardex, inicio, hoy, movimientosInventario);
  const reales = movimientosInventario ? movimientosRealesOrdenados(movimientosInventario) : [];
  const legacy = reales.length > 0 ? filasLegacyPrevias(kardex, reales) : filasOrdenadas(kardex.filas);
  const ventasLegacy = legacy.filter((fila) => fila.tipo === "venta");
  const anulaciones = indexarAnulaciones(reales);
  const ventasReales = reales.filter((mov) => esVentaEfectiva(mov, anulaciones));
  const ultimaVenta = fechaMayor(
    ventasLegacy.at(-1)?.fecha.slice(0, 10) ?? null,
    ventasReales.at(-1)?.fecha.slice(0, 10) ?? null,
  );
  const primeraFecha = fechaMenor(legacy[0]?.fecha.slice(0, 10) ?? null, reales[0]?.fecha.slice(0, 10) ?? null);
  const ventasDocumentos = ventasLegacy.length + ventasReales.length;

  let ventasBrutasCentesimas = 0;
  let devolucionesCentesimas = 0;
  let diasConStock = 0;
  for (const dia of dias) {
    ventasBrutasCentesimas += dia.ventasCentesimas;
    devolucionesCentesimas += dia.devolucionesCentesimas ?? 0;
    if (dia.disponible) diasConStock += 1;
  }
  const ventasCentesimas = Math.max(0, ventasBrutasCentesimas - devolucionesCentesimas);

  const ritmoDiarioCentesimas = diasConStock > 0 ? Math.round(ventasCentesimas / diasConStock) : 0;
  const referenciaSinVenta = ultimaVenta ?? primeraFecha;
  const diasSinVenta = referenciaSinVenta ? Math.max(0, diferenciaDias(referenciaSinVenta, hoy)) : null;

  return {
    ventasCentesimas,
    diasConStock,
    ritmoDiarioCentesimas,
    ventasDocumentos,
    ultimaVenta,
    diasSinVenta,
    historiaSuficiente: ventasDocumentos >= VENTAS_MINIMAS_PROYECCION && ritmoDiarioCentesimas > 0,
  };
}

function decimasDeCobertura(cantidadCentesimas: number, ritmoDiarioCentesimas: number): number | null {
  if (ritmoDiarioCentesimas <= 0) return null;
  return Math.round((Math.max(0, cantidadCentesimas) * 10) / ritmoDiarioCentesimas);
}

function fechaDesdeDecimas(hoy: string, decimas: number | null): string | null {
  if (decimas === null) return null;
  return sumarDias(hoy, Math.ceil(decimas / 10));
}

export function calcularCobertura({
  cantidad,
  existencias,
  ritmoDiarioCentesimas,
  hoy = hoyRD(),
}: {
  cantidad: number;
  existencias: readonly ExistenciaAnalitica[];
  ritmoDiarioCentesimas: number;
  hoy?: string;
}): CoberturaInventario {
  const stockCentesimas = cantidadACentesimas(cantidad);
  const minimoCentesimas = existencias.reduce((suma, existencia) => suma + cantidadACentesimas(existencia.minimo), 0);
  const hayMaximo = existencias.some((existencia) => existencia.maximo !== null);
  const maximoCentesimas = existencias.reduce(
    (suma, existencia) => suma + (existencia.maximo === null ? 0 : cantidadACentesimas(existencia.maximo)),
    0,
  );

  const hastaMinimoCentesimas = Math.max(0, stockCentesimas - minimoCentesimas);
  const diasAlMinimoDecimas = decimasDeCobertura(hastaMinimoCentesimas, ritmoDiarioCentesimas);
  const diasAgotamientoDecimas = decimasDeCobertura(stockCentesimas, ritmoDiarioCentesimas);
  const faltanteMaximoCentesimas = hayMaximo ? Math.max(0, maximoCentesimas - stockCentesimas) : null;

  return {
    ritmoDiarioCentesimas,
    minimoTotal: centesimasACantidad(minimoCentesimas),
    maximoTotal: hayMaximo ? centesimasACantidad(maximoCentesimas) : null,
    diasAlMinimoDecimas,
    diasAgotamientoDecimas,
    fechaMinimo: fechaDesdeDecimas(hoy, diasAlMinimoDecimas),
    fechaAgotamiento: fechaDesdeDecimas(hoy, diasAgotamientoDecimas),
    enOBajoMinimo: minimoCentesimas > 0 && stockCentesimas <= minimoCentesimas,
    faltanteMaximoCentesimas,
  };
}

function stockInicialEscenario(
  stockCentesimas: number,
  maximoCentesimas: number | null,
  escenario: EscenarioProyeccion,
): number {
  if (maximoCentesimas === null || escenario === "sin-pedir") return stockCentesimas;

  const faltante = Math.max(0, maximoCentesimas - stockCentesimas);
  if (escenario === "completar-max") return stockCentesimas + faltante;
  return stockCentesimas + Math.round(faltante / 2);
}

export function construirSerieProyeccion({
  kardex,
  movimientosInventario,
  cantidadActual,
  ritmoDiarioCentesimas,
  minimoTotal,
  maximoTotal,
  hoy = hoyRD(),
  diasProyeccion,
  diasHistorial = 30,
  escenario,
}: {
  kardex: ResultadoKardex;
  movimientosInventario?: readonly MovimientoInventarioFicha[];
  cantidadActual: number;
  ritmoDiarioCentesimas: number;
  minimoTotal: number;
  maximoTotal: number | null;
  hoy?: string;
  diasProyeccion: HorizonteProyeccion;
  diasHistorial?: number;
  escenario: EscenarioProyeccion;
}): PuntoProyeccionStock[] {
  const inicioHistorial = sumarDias(hoy, -(Math.max(1, diasHistorial) - 1));
  const historial = construirDiasInventario(kardex, inicioHistorial, hoy, movimientosInventario);
  const stockCentesimas = Math.max(0, cantidadACentesimas(cantidadActual));
  const maximoCentesimas = maximoTotal === null ? null : cantidadACentesimas(maximoTotal);
  const inicioEscenario = stockInicialEscenario(stockCentesimas, maximoCentesimas, escenario);
  const minimo = centesimasACantidad(cantidadACentesimas(minimoTotal));

  const puntos: PuntoProyeccionStock[] = historial.map((dia) => ({
    fecha: dia.fecha,
    historial: centesimasACantidad(dia.existenciaFinCentesimas),
    proyeccion: null,
    minimo,
  }));

  for (let desplazamiento = 0; desplazamiento <= diasProyeccion; desplazamiento += 1) {
    const fecha = sumarDias(hoy, desplazamiento);
    const proyectadoCentesimas = Math.max(0, inicioEscenario - ritmoDiarioCentesimas * desplazamiento);
    const proyectado = centesimasACantidad(proyectadoCentesimas);

    if (desplazamiento === 0) {
      const actual = puntos.find((punto) => punto.fecha === hoy);
      if (actual) {
        actual.historial = centesimasACantidad(stockCentesimas);
        actual.proyeccion = proyectado;
      } else {
        puntos.push({ fecha, historial: centesimasACantidad(stockCentesimas), proyeccion: proyectado, minimo });
      }
      continue;
    }

    puntos.push({ fecha, historial: null, proyeccion: proyectado, minimo });
  }

  return puntos;
}

export function construirEvolucionMargen(filas: readonly FilaKardex[], precioActual: number): CompraMargenProducto[] {
  const precioCentavos = valorACentavos(precioActual);

  return filasOrdenadas(filas)
    .filter((fila) => fila.tipo === "compra")
    .map((fila) => {
      const costoCentavos = valorACentavos(fila.costoUnitario);
      return {
        documentoId: fila.documentoId,
        terceroId: fila.terceroId,
        terceroNombre: fila.terceroNombre,
        fecha: fila.fecha.slice(0, 10),
        cantidadCentesimas: cantidadACentesimas(fila.entrada),
        costoCentavos,
        margenCentesimas: margenCentesimas(precioCentavos, costoCentavos),
      };
    });
}

export function construirResumenProveedores(
  filas: readonly FilaKardex[],
  precioActual: number,
): ProveedorResumenProducto[] {
  const compras = construirEvolucionMargen(filas, precioActual);
  const ultimas = new Map<string, CompraMargenProducto>();

  for (const compra of compras) {
    ultimas.set(compra.terceroId || compra.terceroNombre, compra);
  }

  return [...ultimas.values()]
    .sort((a, b) => a.costoCentavos - b.costoCentavos || b.fecha.localeCompare(a.fecha))
    .map((compra, indice) => ({
      terceroId: compra.terceroId,
      terceroNombre: compra.terceroNombre,
      fecha: compra.fecha,
      costoCentavos: compra.costoCentavos,
      margenCentesimas: compra.margenCentesimas,
      esMejorPrecio: indice === 0,
    }));
}

function clavesMeses(hoy: string, cantidadMeses: number): { clave: string; etiqueta: string }[] {
  const anio = Number(hoy.slice(0, 4));
  const mes = Number(hoy.slice(5, 7));
  const indiceActual = anio * 12 + (mes - 1);
  const meses: { clave: string; etiqueta: string }[] = [];

  for (let atras = cantidadMeses - 1; atras >= 0; atras -= 1) {
    const indice = indiceActual - atras;
    const anioMes = Math.floor(indice / 12);
    const mesNumero = (indice % 12) + 1;
    meses.push({
      clave: `${anioMes}-${String(mesNumero).padStart(2, "0")}`,
      etiqueta: `${MESES_CORTOS[mesNumero - 1] ?? ""} ${String(anioMes).slice(2)}`,
    });
  }

  return meses;
}

export function construirRendimientoComercial({
  producto,
  filas,
  hoy = hoyRD(),
}: {
  producto: ProductoAnalitica;
  filas: readonly FilaKardex[];
  hoy?: string;
}): RendimientoComercialProducto {
  const mesesBase = clavesMeses(hoy, 6);
  const ventasPorMes = new Map(mesesBase.map((mes) => [mes.clave, 0]));
  const precioCentavos = valorACentavos(producto.precio);
  const ventas = filasOrdenadas(filas).filter((fila) => fila.tipo === "venta");

  let unidades30Centesimas = 0;
  let facturado30Centavos = 0;
  let ganancia30Centavos = 0;

  for (const venta of ventas) {
    const fecha = venta.fecha.slice(0, 10);
    const cantidadCentesimas = cantidadACentesimas(venta.salida);
    const claveMes = fecha.slice(0, 7);
    const acumuladoMes = ventasPorMes.get(claveMes);
    if (acumuladoMes !== undefined) ventasPorMes.set(claveMes, acumuladoMes + cantidadCentesimas);

    const dias = diferenciaDias(fecha, hoy);
    if (dias >= 0 && dias < 30) {
      const costoCentavos = valorACentavos(venta.costoUnitario);
      unidades30Centesimas += cantidadCentesimas;
      facturado30Centavos += Math.round((cantidadCentesimas * precioCentavos) / 100);
      ganancia30Centavos += Math.round((cantidadCentesimas * (precioCentavos - costoCentavos)) / 100);
    }
  }

  const ultimaVenta = ventas.at(-1)?.fecha.slice(0, 10) ?? null;
  const cantidadCentesimas = cantidadACentesimas(producto.cantidad);
  const costoActualCentavos = valorACentavos(producto.costo);

  return {
    meses: mesesBase.map((mes) => ({
      ...mes,
      cantidad: centesimasACantidad(ventasPorMes.get(mes.clave) ?? 0),
    })),
    unidades30: centesimasACantidad(unidades30Centesimas),
    facturado30Centavos,
    ganancia30Centavos,
    ultimaVenta,
    diasUltimaVenta: ultimaVenta ? Math.max(0, diferenciaDias(ultimaVenta, hoy)) : null,
    valorInventarioCentavos: producto.inventariable ? Math.round((cantidadCentesimas * costoActualCentavos) / 100) : 0,
  };
}

export function analizarProducto({
  producto,
  kardex,
  movimientosInventario,
  existencias,
  hoy = hoyRD(),
}: {
  producto: ProductoAnalitica;
  kardex: ResultadoKardex;
  movimientosInventario?: readonly MovimientoInventarioFicha[];
  existencias: readonly ExistenciaAnalitica[];
  hoy?: string;
}): AnaliticaProducto {
  const margen = calcularMargenReal(producto);
  const ritmo = calcularRitmoVentas(kardex, hoy, movimientosInventario);
  const cobertura = calcularCobertura({
    cantidad: producto.cantidad,
    existencias,
    ritmoDiarioCentesimas: ritmo.ritmoDiarioCentesimas,
    hoy,
  });
  const rendimiento = construirRendimientoComercial({ producto, filas: kardex.filas, hoy });
  const dormido =
    producto.inventariable &&
    producto.cantidad > 0 &&
    ritmo.diasSinVenta !== null &&
    ritmo.diasSinVenta >= DIAS_PRODUCTO_DORMIDO;

  return {
    margen,
    ritmo,
    cobertura,
    rendimiento,
    comprasMargen: construirEvolucionMargen(kardex.filas, producto.precio),
    proveedores: construirResumenProveedores(kardex.filas, producto.precio),
    dormido,
    capitalParadoCentavos: rendimiento.valorInventarioCentavos,
  };
}

export function formatoPorcentajeCentesimas(centesimas: number | null): string {
  if (centesimas === null) return "—";
  return `${(centesimas / 100).toLocaleString("es-DO", { maximumFractionDigits: 1 })}%`;
}

export function formatoDiasDecimas(decimas: number | null): string {
  if (decimas === null) return "—";
  const dias = decimas / 10;
  return dias.toLocaleString("es-DO", { maximumFractionDigits: dias % 1 === 0 ? 0 : 1 });
}

export function formatoRitmoDiario(ritmoDiarioCentesimas: number): string {
  return centesimasACantidad(ritmoDiarioCentesimas).toLocaleString("es-DO", { maximumFractionDigits: 2 });
}

export function cantidadDesdeCentesimas(centesimas: number): number {
  return centesimasACantidad(centesimas);
}

export function dineroDesdeCentavos(centavos: number): number {
  return centavosAValor(centavos);
}
