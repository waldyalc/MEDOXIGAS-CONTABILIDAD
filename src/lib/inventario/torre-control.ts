export const VENTANAS_CONTROL = [14, 30, 60] as const;
export type VentanaControl = (typeof VENTANAS_CONTROL)[number];

export const UMBRAL_MARGEN_PCT_DEFECTO = 15;
export const DIAS_CAPITAL_DORMIDO_DEFECTO = 90;
export const DIAS_ABC_DEFECTO = 90;
export const DIAS_HISTORIA_TORRE_CONTROL = 120;
export const VENTANA_OPERATIVA_DEFECTO: VentanaControl = 30;

const MS_POR_DIA = 86_400_000;
const SIN_CATEGORIA = "Sin categoría";

export type ClaseAbc = "A" | "B" | "C";
export type EtiquetaAtencion = "critico" | "bajo-minimo" | "margen" | "dormido" | "negativo";

export interface ProductoTorreEntrada {
  id: string;
  nombre: string;
  referencia: string | null;
  categoriaId: string | null;
  activo: boolean;
  inventariable: boolean;
  cantidad: number;
  precioCentavos: number;
  costoCentavos: number;
  unidadMedida: string;
  creadoEn: string;
}

export interface ExistenciaTorreEntrada {
  productoId: string;
  cantidad: number;
  minimo: number;
  maximo: number | null;
}

export interface CategoriaTorreEntrada {
  id: string;
  nombre: string;
}

export interface VentaTorreEntrada {
  productoId: string;
  fecha: string;
  /** Cantidad vendida en la unidad de la línea; `factorBase` la convierte a unidad base. */
  cantidad: number;
  factorBase: number;
  /** Subtotal neto sin ITBIS de la línea completa, en centavos. */
  subtotalCentavos: number;
  /** Costo unitario histórico en la unidad de la línea, en centavos. */
  costoUnitarioCentavos: number;
}

export interface CompraTorreEntrada {
  productoId: string;
  fecha: string;
  /** Timestamp ISO de creación de la factura de proveedor para desempatar compras del mismo día. */
  creadoEn?: string | null;
  /** Orden de línea dentro de la factura de proveedor para desempate determinístico. */
  ordenLinea?: number | null;
  /** Cantidad comprada en la unidad de la línea; `factorBase` la convierte a unidad base. */
  cantidad: number;
  factorBase: number;
  /** Costo unitario en la unidad de compra de la línea, en centavos. */
  costoUnitarioCentavos: number;
}

export interface DatosTorreControl {
  fechaCorte: string;
  productos: ProductoTorreEntrada[];
  existencias: ExistenciaTorreEntrada[];
  categorias: CategoriaTorreEntrada[];
  ventas: VentaTorreEntrada[];
  compras: CompraTorreEntrada[];
}

export interface OpcionesTorreControl {
  umbralMargenPct?: number;
  diasCapitalDormido?: number;
  diasAbc?: number;
  ventanaOperativaDias?: VentanaControl;
}

export interface ResumenTorreControl {
  valorTotalCentavos: number;
  totalSkusActivos: number;
  totalNegativos: number;
}

export interface MetricasVentana {
  unidadesVendidas: number;
  valorMovidoCentavos: number;
  velocidadDiaria: number;
  diasHastaMinimo: number | null;
  diasHastaCero: number | null;
  tendenciaPct: number | null;
}

export interface ProductoMasVendido extends MetricasVentana {
  productoId: string;
  nombre: string;
  referencia: string | null;
  stock: number;
  minimo: number;
  maximo: number | null;
  unidadMedida: string;
}

export interface VentanaTorreControl {
  dias: VentanaControl;
  topVendidos: ProductoMasVendido[];
}

export interface ProductoCritico {
  productoId: string;
  nombre: string;
  referencia: string | null;
  stock: number;
  minimo: number;
  maximo: number | null;
  unidadMedida: string;
  diasHastaMinimo: number | null;
  negativo: boolean;
}

export interface ProductoBajoMinimo {
  productoId: string;
  nombre: string;
  referencia: string | null;
  stock: number;
  minimo: number;
  maximo: number | null;
  unidadMedida: string;
  cantidadSugerida: number;
  costoReposicionCentavos: number;
}

export interface ProductoAlertaMargen {
  productoId: string;
  nombre: string;
  referencia: string | null;
  precioCentavos: number;
  costoCentavos: number;
  margenPct: number;
  ultimoCostoCompraCentavos: number | null;
  margenConUltimoCostoPct: number | null;
  costoCompraSubio: boolean;
}

export interface ProductoCapitalDormido {
  productoId: string;
  nombre: string;
  referencia: string | null;
  categoriaId: string | null;
  categoriaNombre: string;
  stock: number;
  unidadMedida: string;
  diasSinVenta: number;
  fechaUltimaVenta: string | null;
  valorDormidoCentavos: number;
}

export interface KpiCriticos {
  cantidadSkus: number;
  negativos: number;
  tieneNegativos: boolean;
  productos: ProductoCritico[];
}

export interface KpiBajoMinimo {
  cantidadSkus: number;
  costoReposicionCentavos: number;
  productos: ProductoBajoMinimo[];
}

export interface KpiAlertasMargen {
  cantidadSkus: number;
  productos: ProductoAlertaMargen[];
}

export interface KpiCapitalDormido {
  cantidadSkus: number;
  valorDormidoCentavos: number;
  porcentajeInventario: number;
  productos: ProductoCapitalDormido[];
}

export interface ItemClasificacionAbc {
  productoId: string;
  nombre: string;
  referencia: string | null;
  clase: ClaseAbc;
  unidadesVendidas: number;
  valorVentasCentavos: number;
  porcentajeVentas: number;
  porcentajeAcumulado: number;
}

export interface ClasificacionAbc {
  dias: number;
  criterio: "costo";
  items: ItemClasificacionAbc[];
}

export interface CapitalCategoria {
  categoriaId: string | null;
  nombre: string;
  valorInvertidoCentavos: number;
  capitalActivoCentavos: number;
  capitalDormidoCentavos: number;
  porcentajeDormido: number;
  piezasDormidas: number;
  skusDormidos: number;
  piezasCriticas: number;
  skusCriticos: number;
}

export interface SaludCapitalCategorias {
  valorInvertidoCentavos: number;
  capitalActivoCentavos: number;
  capitalDormidoCentavos: number;
  porcentajeDormido: number;
  topCategorias: CapitalCategoria[];
}

export interface FilaAtencionInmediata {
  productoId: string;
  nombre: string;
  referencia: string | null;
  claseAbc: ClaseAbc;
  stock: number;
  minimo: number;
  maximo: number | null;
  unidadMedida: string;
  diasHastaMinimo: number | null;
  margenPct: number | null;
  diasSinVenta: number | null;
  valorInventarioCentavos: number;
  etiquetas: EtiquetaAtencion[];
  accionSugerida: string;
}

export interface ParametrosTorreControl {
  umbralMargenPct: number;
  diasCapitalDormido: number;
  diasAbc: number;
  ventanaOperativaDias: VentanaControl;
}

export interface TorreControl {
  fechaCorte: string;
  parametros: ParametrosTorreControl;
  resumen: ResumenTorreControl;
  kpis: {
    criticos: KpiCriticos;
    bajoMinimo: KpiBajoMinimo;
    alertasMargen: KpiAlertasMargen;
    capitalDormido: KpiCapitalDormido;
  };
  ventanas: VentanaTorreControl[];
  saludCapitalCategorias: SaludCapitalCategorias;
  abc: ClasificacionAbc;
  atencionInmediata: FilaAtencionInmediata[];
}

interface ProductoInterno {
  id: string;
  nombre: string;
  referencia: string | null;
  categoriaId: string | null;
  categoriaNombre: string;
  activo: boolean;
  inventariable: boolean;
  stock: number;
  minimo: number;
  maximo: number | null;
  precioCentavos: number;
  costoCentavos: number;
  unidadMedida: string;
  creadoEnMs: number | null;
  valorInventarioCentavos: number;
}

interface VentaInterna {
  fechaMs: number;
  fecha: string;
  cantidadBase: number;
  subtotalCentavos: number;
  costoTotalCentavos: number;
}

interface CompraInterna {
  fechaMs: number;
  creadoEnMs: number | null;
  ordenLinea: number;
  cantidadBase: number;
  costoUnitarioBaseCentavos: number;
  orden: number;
}

interface MetricasInternas {
  unidadesVendidas: number;
  valorMovidoCentavos: number;
  velocidadDiariaExacta: number;
  diasHastaMinimoExacto: number | null;
  diasHastaCeroExacto: number | null;
  tendenciaExactaPct: number | null;
}

function redondear(valor: number, decimales = 2): number {
  if (!Number.isFinite(valor)) return 0;
  const factor = 10 ** decimales;
  const escalado = valor * factor;
  const redondeado = escalado < 0 ? -Math.round(-escalado) : Math.round(escalado);
  const resultado = redondeado / factor;
  return Object.is(resultado, -0) ? 0 : resultado;
}

function redondearCantidad(valor: number): number {
  return redondear(valor, 2);
}

function cantidadPositiva(valor: number): number {
  return Number.isFinite(valor) && valor > 0 ? valor : 0;
}

function centavosPositivos(valor: number): number {
  return Number.isFinite(valor) && valor > 0 ? Math.round(valor) : 0;
}

function fechaMs(fecha: string): number | null {
  const texto = fecha.slice(0, 10);
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!coincidencia) return null;

  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);
  const ms = Date.UTC(anio, mes - 1, dia);
  if (new Date(ms).toISOString().slice(0, 10) !== texto) return null;
  return ms;
}

function fechaDesdeMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function restarDias(fecha: string, dias: number): string {
  const ms = fechaMs(fecha);
  if (ms === null || !Number.isFinite(dias) || dias < 0) return fecha.slice(0, 10);
  return fechaDesdeMs(ms - Math.round(dias) * MS_POR_DIA);
}

function diasEntre(desdeMs: number, hastaMs: number): number {
  return Math.max(0, Math.floor((hastaMs - desdeMs) / MS_POR_DIA));
}

function enVentana(ms: number, corteMs: number, dias: number, ventanasHaciaAtras = 0): boolean {
  const finMs = corteMs - ventanasHaciaAtras * dias * MS_POR_DIA;
  const inicioMs = finMs - (dias - 1) * MS_POR_DIA;
  return ms >= inicioMs && ms <= finMs;
}

function esVentanaControl(valor: number): valor is VentanaControl {
  return VENTANAS_CONTROL.some((ventana) => ventana === valor);
}

function enteroPositivo(valor: number | undefined, porDefecto: number): number {
  if (valor == null || !Number.isFinite(valor) || valor <= 0) return porDefecto;
  return Math.max(1, Math.round(valor));
}

function margenPct(precioCentavos: number, costoCentavos: number): number | null {
  if (precioCentavos <= 0 || costoCentavos <= 0) return null;
  return redondear(((precioCentavos - costoCentavos) / precioCentavos) * 100, 2);
}

function porcentaje(numerador: number, denominador: number): number {
  if (!Number.isFinite(numerador) || !Number.isFinite(denominador) || denominador <= 0) return 0;
  return redondear((numerador / denominador) * 100, 2);
}

function valorInventario(stock: number, costoCentavos: number): number {
  return Math.round(Math.max(0, stock) * centavosPositivos(costoCentavos));
}

function cantidadBase(cantidad: number, factorBase: number): number {
  const cantidadValida = cantidadPositiva(cantidad);
  if (cantidadValida <= 0) return 0;
  const factor = cantidadPositiva(factorBase) || 1;
  return redondearCantidad(cantidadValida * factor);
}

function prepararProductos(datos: DatosTorreControl): ProductoInterno[] {
  const categorias = new Map(datos.categorias.map((categoria) => [categoria.id, categoria.nombre]));
  const minimos = new Map<string, { minimo: number; maximo: number; filas: number; filasConMaximo: number }>();

  for (const existencia of datos.existencias) {
    if (!existencia.productoId) continue;
    const actual = minimos.get(existencia.productoId) ?? { minimo: 0, maximo: 0, filas: 0, filasConMaximo: 0 };
    actual.minimo += cantidadPositiva(existencia.minimo);
    actual.filas += 1;
    if (existencia.maximo != null && Number.isFinite(existencia.maximo) && existencia.maximo > 0) {
      actual.maximo += existencia.maximo;
      actual.filasConMaximo += 1;
    }
    minimos.set(existencia.productoId, actual);
  }

  return datos.productos
    .filter((producto) => producto.id !== "")
    .map((producto) => {
      const stock = redondearCantidad(Number.isFinite(producto.cantidad) ? producto.cantidad : 0);
      const limites = minimos.get(producto.id);
      const minimo = redondearCantidad(limites?.minimo ?? 0);
      const maximo =
        limites && limites.filas > 0 && limites.filas === limites.filasConMaximo
          ? redondearCantidad(limites.maximo)
          : null;
      const costoCentavos = centavosPositivos(producto.costoCentavos);

      return {
        id: producto.id,
        nombre: producto.nombre,
        referencia: producto.referencia,
        categoriaId: producto.categoriaId,
        categoriaNombre: producto.categoriaId ? (categorias.get(producto.categoriaId) ?? SIN_CATEGORIA) : SIN_CATEGORIA,
        activo: producto.activo,
        inventariable: producto.inventariable,
        stock,
        minimo,
        maximo,
        precioCentavos: centavosPositivos(producto.precioCentavos),
        costoCentavos,
        unidadMedida: producto.unidadMedida,
        creadoEnMs: fechaMs(producto.creadoEn),
        valorInventarioCentavos: valorInventario(stock, costoCentavos),
      };
    });
}

function prepararVentas(ventas: readonly VentaTorreEntrada[]): Map<string, VentaInterna[]> {
  const porProducto = new Map<string, VentaInterna[]>();

  for (const venta of ventas) {
    const ms = fechaMs(venta.fecha);
    const base = cantidadBase(venta.cantidad, venta.factorBase);
    if (!venta.productoId || ms === null || base <= 0) continue;

    const cantidadLinea = cantidadPositiva(venta.cantidad);
    const costoUnitario = centavosPositivos(venta.costoUnitarioCentavos);
    const normalizada: VentaInterna = {
      fechaMs: ms,
      fecha: fechaDesdeMs(ms),
      cantidadBase: base,
      subtotalCentavos: centavosPositivos(venta.subtotalCentavos),
      costoTotalCentavos: Math.round(cantidadLinea * costoUnitario),
    };

    const actuales = porProducto.get(venta.productoId);
    if (actuales) actuales.push(normalizada);
    else porProducto.set(venta.productoId, [normalizada]);
  }

  return porProducto;
}

function prepararCompras(compras: readonly CompraTorreEntrada[]): Map<string, CompraInterna[]> {
  const porProducto = new Map<string, CompraInterna[]>();

  compras.forEach((compra, orden) => {
    const ms = fechaMs(compra.fecha);
    const base = cantidadBase(compra.cantidad, compra.factorBase);
    const costo = centavosPositivos(compra.costoUnitarioCentavos);
    if (!compra.productoId || ms === null || base <= 0 || costo <= 0) return;

    const cantidadLinea = cantidadPositiva(compra.cantidad);
    const creadoEnMs = compra.creadoEn ? Date.parse(compra.creadoEn) : Number.NaN;
    const ordenLinea =
      compra.ordenLinea != null && Number.isFinite(compra.ordenLinea) ? Math.trunc(compra.ordenLinea) : 0;
    const normalizada: CompraInterna = {
      fechaMs: ms,
      creadoEnMs: Number.isFinite(creadoEnMs) ? creadoEnMs : null,
      ordenLinea,
      cantidadBase: base,
      costoUnitarioBaseCentavos: Math.max(1, Math.round((costo * cantidadLinea) / base)),
      orden,
    };

    const actuales = porProducto.get(compra.productoId);
    if (actuales) actuales.push(normalizada);
    else porProducto.set(compra.productoId, [normalizada]);
  });

  return porProducto;
}

/**
 * Fórmula operativa acordada: sin una reconstrucción diaria completa de stock,
 * `velocidadDiaria = unidades base vendidas en la ventana / días calendario de
 * la ventana`. Las ventanas son inclusivas y la tendencia compara contra el
 * periodo inmediatamente anterior del mismo tamaño. Esta aproximación evita
 * dividir por cero y se recalcula en 14, 30 y 60 días.
 */
function calcularMetricasVentana(
  producto: ProductoInterno,
  ventas: readonly VentaInterna[],
  corteMs: number,
  dias: VentanaControl,
): MetricasInternas {
  let unidadesVendidas = 0;
  let valorMovidoCentavos = 0;
  let unidadesAnteriores = 0;

  for (const venta of ventas) {
    if (enVentana(venta.fechaMs, corteMs, dias)) {
      unidadesVendidas += venta.cantidadBase;
      valorMovidoCentavos += venta.subtotalCentavos;
    } else if (enVentana(venta.fechaMs, corteMs, dias, 1)) {
      unidadesAnteriores += venta.cantidadBase;
    }
  }

  const velocidadDiariaExacta = unidadesVendidas > 0 ? unidadesVendidas / dias : 0;
  const velocidadAnterior = unidadesAnteriores > 0 ? unidadesAnteriores / dias : 0;

  let diasHastaMinimoExacto: number | null = null;
  if (producto.minimo > 0) {
    if (producto.stock <= producto.minimo) diasHastaMinimoExacto = 0;
    else if (velocidadDiariaExacta > 0) {
      diasHastaMinimoExacto = Math.max(0, producto.stock - producto.minimo) / velocidadDiariaExacta;
    }
  }

  const diasHastaCeroExacto = velocidadDiariaExacta > 0 ? Math.max(0, producto.stock) / velocidadDiariaExacta : null;
  const tendenciaExactaPct =
    velocidadAnterior > 0 ? ((velocidadDiariaExacta - velocidadAnterior) / velocidadAnterior) * 100 : null;

  return {
    unidadesVendidas: redondearCantidad(unidadesVendidas),
    valorMovidoCentavos: Math.round(valorMovidoCentavos),
    velocidadDiariaExacta,
    diasHastaMinimoExacto,
    diasHastaCeroExacto,
    tendenciaExactaPct,
  };
}

function publicarMetricas(metricas: MetricasInternas): MetricasVentana {
  return {
    unidadesVendidas: metricas.unidadesVendidas,
    valorMovidoCentavos: metricas.valorMovidoCentavos,
    velocidadDiaria: redondear(metricas.velocidadDiariaExacta, 4),
    diasHastaMinimo: metricas.diasHastaMinimoExacto === null ? null : redondear(metricas.diasHastaMinimoExacto, 2),
    diasHastaCero: metricas.diasHastaCeroExacto === null ? null : redondear(metricas.diasHastaCeroExacto, 2),
    tendenciaPct: metricas.tendenciaExactaPct === null ? null : redondear(metricas.tendenciaExactaPct, 2),
  };
}

function compararNombre(a: string, b: string): number {
  return a.localeCompare(b, "es", { sensitivity: "base" });
}

function calcularAbc(
  productos: readonly ProductoInterno[],
  ventasPorProducto: ReadonlyMap<string, VentaInterna[]>,
  corteMs: number,
  dias: number,
): ClasificacionAbc {
  const valores = productos.map((producto) => {
    let unidadesVendidas = 0;
    let valorVentasCentavos = 0;

    for (const venta of ventasPorProducto.get(producto.id) ?? []) {
      if (!enVentana(venta.fechaMs, corteMs, dias)) continue;
      unidadesVendidas += venta.cantidadBase;
      valorVentasCentavos += venta.costoTotalCentavos > 0 ? venta.costoTotalCentavos : venta.subtotalCentavos;
    }

    return {
      productoId: producto.id,
      nombre: producto.nombre,
      referencia: producto.referencia,
      unidadesVendidas: redondearCantidad(unidadesVendidas),
      valorVentasCentavos: Math.round(valorVentasCentavos),
    };
  });

  valores.sort(
    (a, b) =>
      b.valorVentasCentavos - a.valorVentasCentavos ||
      b.unidadesVendidas - a.unidadesVendidas ||
      compararNombre(a.nombre, b.nombre) ||
      a.productoId.localeCompare(b.productoId),
  );

  const total = valores.reduce((suma, item) => suma + item.valorVentasCentavos, 0);
  let acumulado = 0;

  const items = valores.map<ItemClasificacionAbc>((item) => {
    const antes = acumulado;
    acumulado += item.valorVentasCentavos;

    let clase: ClaseAbc = "C";
    if (total > 0 && item.valorVentasCentavos > 0) {
      if (antes * 100 < 80 * total) clase = "A";
      else if (antes * 100 < 95 * total) clase = "B";
    }

    return {
      ...item,
      clase,
      porcentajeVentas: porcentaje(item.valorVentasCentavos, total),
      porcentajeAcumulado: porcentaje(acumulado, total),
    };
  });

  return { dias, criterio: "costo", items };
}

function accionSugerida(etiquetas: readonly EtiquetaAtencion[], stock: number): string {
  if (etiquetas.includes("negativo")) return "Regularizar el stock negativo y revisar movimientos";
  if (etiquetas.includes("critico") && stock <= 0) return "Reponer de inmediato; no hay existencias";
  if (etiquetas.includes("critico")) return "Programar la compra antes de tocar el mínimo";
  if (etiquetas.includes("bajo-minimo")) return "Reponer hasta el máximo configurado";
  if (etiquetas.includes("margen")) return "Revisar el precio de venta y el costo de compra";
  return "Evaluar promoción o liquidación para liberar capital";
}

function prioridadAtencion(etiquetas: readonly EtiquetaAtencion[]): number {
  if (etiquetas.includes("negativo")) return 0;
  if (etiquetas.includes("critico")) return 1;
  if (etiquetas.includes("bajo-minimo")) return 2;
  if (etiquetas.includes("margen")) return 3;
  return 4;
}

function compararComprasCronologico(a: CompraInterna, b: CompraInterna): number {
  if (a.fechaMs !== b.fechaMs) return a.fechaMs - b.fechaMs;
  if (a.creadoEnMs !== null && b.creadoEnMs !== null && a.creadoEnMs !== b.creadoEnMs) {
    return a.creadoEnMs - b.creadoEnMs;
  }
  if (a.ordenLinea !== b.ordenLinea) return a.ordenLinea - b.ordenLinea;
  return a.orden - b.orden;
}

function ultimaCompra(compras: readonly CompraInterna[]): {
  ultimoCostoCentavos: number | null;
  costoCompraSubio: boolean;
} {
  const ordenadas = [...compras].sort(compararComprasCronologico);
  const ultima = ordenadas.at(-1);
  const anterior = ordenadas.at(-2);

  return {
    ultimoCostoCentavos: ultima?.costoUnitarioBaseCentavos ?? null,
    costoCompraSubio:
      ultima != null && anterior != null && ultima.costoUnitarioBaseCentavos > anterior.costoUnitarioBaseCentavos,
  };
}

type MetricasPorProducto = Map<string, Map<VentanaControl, MetricasInternas>>;

function calcularMetricasPorProducto(
  inventariables: readonly ProductoInterno[],
  ventasPorProducto: ReadonlyMap<string, VentaInterna[]>,
  corteMs: number,
): MetricasPorProducto {
  const metricasPorProducto: MetricasPorProducto = new Map();

  for (const producto of inventariables) {
    const porVentana = new Map<VentanaControl, MetricasInternas>();
    for (const dias of VENTANAS_CONTROL) {
      porVentana.set(dias, calcularMetricasVentana(producto, ventasPorProducto.get(producto.id) ?? [], corteMs, dias));
    }
    metricasPorProducto.set(producto.id, porVentana);
  }

  return metricasPorProducto;
}

function calcularVentanas(
  inventariables: readonly ProductoInterno[],
  metricasPorProducto: MetricasPorProducto,
): VentanaTorreControl[] {
  return VENTANAS_CONTROL.map<VentanaTorreControl>((dias) => {
    const topVendidos = inventariables
      .map((producto) => {
        const metricas = metricasPorProducto.get(producto.id)?.get(dias);
        if (!metricas || (metricas.unidadesVendidas <= 0 && metricas.valorMovidoCentavos <= 0)) return null;

        return {
          productoId: producto.id,
          nombre: producto.nombre,
          referencia: producto.referencia,
          stock: producto.stock,
          minimo: producto.minimo,
          maximo: producto.maximo,
          unidadMedida: producto.unidadMedida,
          ...publicarMetricas(metricas),
        } satisfies ProductoMasVendido;
      })
      .filter((producto): producto is ProductoMasVendido => producto !== null)
      .sort(
        (a, b) =>
          b.valorMovidoCentavos - a.valorMovidoCentavos ||
          b.unidadesVendidas - a.unidadesVendidas ||
          compararNombre(a.nombre, b.nombre) ||
          a.productoId.localeCompare(b.productoId),
      )
      .slice(0, 5);

    return { dias, topVendidos };
  });
}

function esCritico(producto: ProductoInterno, metricas: MetricasInternas | undefined): boolean {
  if (producto.stock <= 0) return true;

  return (
    producto.stock > 0 &&
    producto.minimo > 0 &&
    (metricas?.velocidadDiariaExacta ?? 0) > 0 &&
    metricas?.diasHastaMinimoExacto != null &&
    metricas.diasHastaMinimoExacto <= 3
  );
}

function calcularCriticos(
  inventariables: readonly ProductoInterno[],
  metricasPorProducto: MetricasPorProducto,
  ventanaOperativaDias: VentanaControl,
): ProductoCritico[] {
  return inventariables
    .filter((producto) => esCritico(producto, metricasPorProducto.get(producto.id)?.get(ventanaOperativaDias)))
    .map((producto) => {
      const metricas = metricasPorProducto.get(producto.id)?.get(ventanaOperativaDias);
      return {
        productoId: producto.id,
        nombre: producto.nombre,
        referencia: producto.referencia,
        stock: producto.stock,
        minimo: producto.minimo,
        maximo: producto.maximo,
        unidadMedida: producto.unidadMedida,
        diasHastaMinimo: metricas?.diasHastaMinimoExacto == null ? null : redondear(metricas.diasHastaMinimoExacto, 2),
        negativo: producto.stock < 0,
      } satisfies ProductoCritico;
    })
    .sort(
      (a, b) =>
        Number(b.negativo) - Number(a.negativo) ||
        a.stock - b.stock ||
        (a.diasHastaMinimo ?? Number.POSITIVE_INFINITY) - (b.diasHastaMinimo ?? Number.POSITIVE_INFINITY) ||
        compararNombre(a.nombre, b.nombre),
    );
}

function calcularBajoMinimo(inventariables: readonly ProductoInterno[]): ProductoBajoMinimo[] {
  return inventariables
    .filter((producto) => producto.stock > 0 && producto.minimo > 0 && producto.stock <= producto.minimo)
    .map((producto) => {
      const objetivo = producto.maximo ?? producto.minimo;
      const cantidadSugerida = redondearCantidad(Math.max(0, objetivo - producto.stock));
      return {
        productoId: producto.id,
        nombre: producto.nombre,
        referencia: producto.referencia,
        stock: producto.stock,
        minimo: producto.minimo,
        maximo: producto.maximo,
        unidadMedida: producto.unidadMedida,
        cantidadSugerida,
        costoReposicionCentavos: Math.round(cantidadSugerida * producto.costoCentavos),
      } satisfies ProductoBajoMinimo;
    })
    .sort((a, b) => b.costoReposicionCentavos - a.costoReposicionCentavos || compararNombre(a.nombre, b.nombre));
}

function alertaMargenProducto(
  producto: ProductoInterno,
  compras: readonly CompraInterna[],
  umbralMargenPct: number,
): ProductoAlertaMargen | null {
  const margen = margenPct(producto.precioCentavos, producto.costoCentavos);
  if (margen === null) return null;

  const ultima = ultimaCompra(compras);
  const margenUltimoCosto =
    ultima.ultimoCostoCentavos === null ? null : margenPct(producto.precioCentavos, ultima.ultimoCostoCentavos);
  const margenExacto = ((producto.precioCentavos - producto.costoCentavos) / producto.precioCentavos) * 100;
  const margenUltimoExacto =
    ultima.ultimoCostoCentavos === null
      ? null
      : ((producto.precioCentavos - ultima.ultimoCostoCentavos) / producto.precioCentavos) * 100;
  const costoCompraSubio =
    ultima.ultimoCostoCentavos !== null &&
    (ultima.costoCompraSubio || ultima.ultimoCostoCentavos > producto.costoCentavos);
  const alerta =
    margenExacto < umbralMargenPct ||
    (costoCompraSubio && margenUltimoExacto !== null && margenUltimoExacto < umbralMargenPct);

  if (!alerta) return null;

  return {
    productoId: producto.id,
    nombre: producto.nombre,
    referencia: producto.referencia,
    precioCentavos: producto.precioCentavos,
    costoCentavos: producto.costoCentavos,
    margenPct: margen,
    ultimoCostoCompraCentavos: ultima.ultimoCostoCentavos,
    margenConUltimoCostoPct: margenUltimoCosto,
    costoCompraSubio,
  };
}

function calcularAlertasMargen(
  activos: readonly ProductoInterno[],
  comprasPorProducto: ReadonlyMap<string, CompraInterna[]>,
  umbralMargenPct: number,
): ProductoAlertaMargen[] {
  return activos
    .map((producto) => alertaMargenProducto(producto, comprasPorProducto.get(producto.id) ?? [], umbralMargenPct))
    .filter((producto): producto is ProductoAlertaMargen => producto !== null)
    .sort((a, b) => a.margenPct - b.margenPct || compararNombre(a.nombre, b.nombre));
}

interface RecenciaVentas {
  diasSinVentaPorProducto: Map<string, number | null>;
  fechaUltimaVentaPorProducto: Map<string, string | null>;
}

/**
 * Si no hay venta en el histórico cargado, `diasSinVenta` usa la creación del
 * producto como cota disponible. Con 120 días de lectura, una venta dentro de
 * los últimos 90 días siempre queda dentro del histórico consultado.
 */
function calcularRecenciaVentas(
  activos: readonly ProductoInterno[],
  ventasPorProducto: ReadonlyMap<string, VentaInterna[]>,
  corteMs: number,
): RecenciaVentas {
  const diasSinVentaPorProducto = new Map<string, number | null>();
  const fechaUltimaVentaPorProducto = new Map<string, string | null>();

  for (const producto of activos) {
    const ventas = ventasPorProducto.get(producto.id) ?? [];
    const ultimaVenta = ventas.reduce<VentaInterna | null>((ultima, venta) => {
      if (venta.fechaMs > corteMs) return ultima;
      if (!ultima || venta.fechaMs > ultima.fechaMs) return venta;
      return ultima;
    }, null);

    let diasSinVenta: number | null = null;
    if (ultimaVenta) diasSinVenta = diasEntre(ultimaVenta.fechaMs, corteMs);
    else if (producto.creadoEnMs !== null) diasSinVenta = diasEntre(producto.creadoEnMs, corteMs);

    diasSinVentaPorProducto.set(producto.id, diasSinVenta);
    fechaUltimaVentaPorProducto.set(producto.id, ultimaVenta?.fecha ?? null);
  }

  return { diasSinVentaPorProducto, fechaUltimaVentaPorProducto };
}

function calcularCapitalDormido(
  inventariables: readonly ProductoInterno[],
  recencia: RecenciaVentas,
  diasCapitalDormido: number,
): ProductoCapitalDormido[] {
  return inventariables
    .map((producto) => {
      if (producto.stock <= 0) return null;
      const diasSinVenta = recencia.diasSinVentaPorProducto.get(producto.id) ?? null;
      if (diasSinVenta === null || diasSinVenta < diasCapitalDormido) return null;

      return {
        productoId: producto.id,
        nombre: producto.nombre,
        referencia: producto.referencia,
        categoriaId: producto.categoriaId,
        categoriaNombre: producto.categoriaNombre,
        stock: producto.stock,
        unidadMedida: producto.unidadMedida,
        diasSinVenta,
        fechaUltimaVenta: recencia.fechaUltimaVentaPorProducto.get(producto.id) ?? null,
        valorDormidoCentavos: producto.valorInventarioCentavos,
      } satisfies ProductoCapitalDormido;
    })
    .filter((producto): producto is ProductoCapitalDormido => producto !== null)
    .sort((a, b) => b.valorDormidoCentavos - a.valorDormidoCentavos || compararNombre(a.nombre, b.nombre));
}

function calcularSaludCapitalCategorias(
  inventariables: readonly ProductoInterno[],
  idsCriticos: ReadonlySet<string>,
  idsDormidos: ReadonlySet<string>,
  valorTotalCentavos: number,
  valorDormidoCentavos: number,
): SaludCapitalCategorias {
  const categorias = new Map<string, CapitalCategoria>();

  for (const producto of inventariables) {
    const clave = producto.categoriaId ?? "__sin_categoria__";
    const actual =
      categorias.get(clave) ??
      ({
        categoriaId: producto.categoriaId,
        nombre: producto.categoriaNombre,
        valorInvertidoCentavos: 0,
        capitalActivoCentavos: 0,
        capitalDormidoCentavos: 0,
        porcentajeDormido: 0,
        piezasDormidas: 0,
        skusDormidos: 0,
        piezasCriticas: 0,
        skusCriticos: 0,
      } satisfies CapitalCategoria);

    actual.valorInvertidoCentavos += producto.valorInventarioCentavos;
    if (idsDormidos.has(producto.id)) {
      actual.capitalDormidoCentavos += producto.valorInventarioCentavos;
      actual.piezasDormidas = redondearCantidad(actual.piezasDormidas + Math.max(0, producto.stock));
      actual.skusDormidos += 1;
    }
    if (idsCriticos.has(producto.id)) {
      actual.piezasCriticas = redondearCantidad(actual.piezasCriticas + Math.max(0, producto.stock));
      actual.skusCriticos += 1;
    }
    categorias.set(clave, actual);
  }

  const topCategorias = [...categorias.values()]
    .map((categoria) => ({
      ...categoria,
      capitalActivoCentavos: Math.max(0, categoria.valorInvertidoCentavos - categoria.capitalDormidoCentavos),
      porcentajeDormido: porcentaje(categoria.capitalDormidoCentavos, categoria.valorInvertidoCentavos),
    }))
    .sort(
      (a, b) =>
        b.valorInvertidoCentavos - a.valorInvertidoCentavos ||
        b.capitalDormidoCentavos - a.capitalDormidoCentavos ||
        compararNombre(a.nombre, b.nombre),
    )
    .slice(0, 5);

  return {
    valorInvertidoCentavos: valorTotalCentavos,
    capitalActivoCentavos: Math.max(0, valorTotalCentavos - valorDormidoCentavos),
    capitalDormidoCentavos: valorDormidoCentavos,
    porcentajeDormido: porcentaje(valorDormidoCentavos, valorTotalCentavos),
    topCategorias,
  };
}

interface ContextoAtencion {
  metricasPorProducto: MetricasPorProducto;
  ventanaOperativaDias: VentanaControl;
  idsCriticos: ReadonlySet<string>;
  idsBajoMinimo: ReadonlySet<string>;
  margenPorProducto: ReadonlyMap<string, ProductoAlertaMargen>;
  idsDormidos: ReadonlySet<string>;
  abcPorProducto: ReadonlyMap<string, ItemClasificacionAbc>;
  diasSinVentaPorProducto: ReadonlyMap<string, number | null>;
}

function etiquetasDeAtencion(producto: ProductoInterno, contexto: ContextoAtencion): EtiquetaAtencion[] {
  const etiquetas: EtiquetaAtencion[] = [];

  if (producto.inventariable && producto.stock < 0) etiquetas.push("negativo");
  if (contexto.idsCriticos.has(producto.id)) etiquetas.push("critico");
  if (contexto.idsBajoMinimo.has(producto.id)) etiquetas.push("bajo-minimo");
  if (contexto.margenPorProducto.has(producto.id)) etiquetas.push("margen");
  if (contexto.idsDormidos.has(producto.id)) etiquetas.push("dormido");

  return etiquetas;
}

function filaAtencion(producto: ProductoInterno, contexto: ContextoAtencion): FilaAtencionInmediata | null {
  const etiquetas = etiquetasDeAtencion(producto, contexto);
  if (etiquetas.length === 0) return null;

  const metricas = contexto.metricasPorProducto.get(producto.id)?.get(contexto.ventanaOperativaDias);
  const margen = contexto.margenPorProducto.get(producto.id);

  return {
    productoId: producto.id,
    nombre: producto.nombre,
    referencia: producto.referencia,
    claseAbc: contexto.abcPorProducto.get(producto.id)?.clase ?? "C",
    stock: producto.stock,
    minimo: producto.minimo,
    maximo: producto.maximo,
    unidadMedida: producto.unidadMedida,
    diasHastaMinimo: metricas?.diasHastaMinimoExacto == null ? null : redondear(metricas.diasHastaMinimoExacto, 2),
    margenPct: margen?.margenPct ?? margenPct(producto.precioCentavos, producto.costoCentavos),
    diasSinVenta: contexto.diasSinVentaPorProducto.get(producto.id) ?? null,
    valorInventarioCentavos: producto.inventariable ? producto.valorInventarioCentavos : 0,
    etiquetas,
    accionSugerida: accionSugerida(etiquetas, producto.stock),
  };
}

function calcularAtencionInmediata(
  activos: readonly ProductoInterno[],
  contexto: ContextoAtencion,
): FilaAtencionInmediata[] {
  return activos
    .map((producto) => filaAtencion(producto, contexto))
    .filter((fila): fila is FilaAtencionInmediata => fila !== null)
    .sort(
      (a, b) =>
        prioridadAtencion(a.etiquetas) - prioridadAtencion(b.etiquetas) ||
        (a.diasHastaMinimo ?? Number.POSITIVE_INFINITY) - (b.diasHastaMinimo ?? Number.POSITIVE_INFINITY) ||
        b.valorInventarioCentavos - a.valorInventarioCentavos ||
        compararNombre(a.nombre, b.nombre) ||
        a.productoId.localeCompare(b.productoId),
    );
}

/**
 * Calcula los días mínimos de histórico que debe cargar el servidor para cubrir
 * las ventanas operativas (60d + 60d = 120d), `diasCapitalDormido` y `diasAbc`.
 */
export function calcularDiasHistoriaTorre(opciones: OpcionesTorreControl = {}): number {
  const diasCapitalDormido = enteroPositivo(opciones.diasCapitalDormido, DIAS_CAPITAL_DORMIDO_DEFECTO);
  const diasAbc = enteroPositivo(opciones.diasAbc, DIAS_ABC_DEFECTO);
  return Math.max(DIAS_HISTORIA_TORRE_CONTROL, diasCapitalDormido, diasAbc);
}

export function calcularTorreControl(datos: DatosTorreControl, opciones: OpcionesTorreControl = {}): TorreControl {
  const corteMs = fechaMs(datos.fechaCorte) ?? fechaMs(new Date().toISOString()) ?? 0;
  const corte = fechaDesdeMs(corteMs);
  const umbralMargenPct = Number.isFinite(opciones.umbralMargenPct)
    ? (opciones.umbralMargenPct ?? UMBRAL_MARGEN_PCT_DEFECTO)
    : UMBRAL_MARGEN_PCT_DEFECTO;
  const diasCapitalDormido = enteroPositivo(opciones.diasCapitalDormido, DIAS_CAPITAL_DORMIDO_DEFECTO);
  const diasAbc = enteroPositivo(opciones.diasAbc, DIAS_ABC_DEFECTO);
  const ventanaOperativaDias =
    opciones.ventanaOperativaDias != null && esVentanaControl(opciones.ventanaOperativaDias)
      ? opciones.ventanaOperativaDias
      : VENTANA_OPERATIVA_DEFECTO;

  const productos = prepararProductos(datos);
  const activos = productos.filter((producto) => producto.activo);
  const inventariables = activos.filter((producto) => producto.inventariable);
  const ventasPorProducto = prepararVentas(datos.ventas);
  const comprasPorProducto = prepararCompras(datos.compras);

  const valorTotalCentavos = inventariables.reduce((suma, producto) => suma + producto.valorInventarioCentavos, 0);
  const totalNegativos = inventariables.filter((producto) => producto.stock < 0).length;
  const abc = calcularAbc(activos, ventasPorProducto, corteMs, diasAbc);
  const metricasPorProducto = calcularMetricasPorProducto(inventariables, ventasPorProducto, corteMs);
  const ventanas = calcularVentanas(inventariables, metricasPorProducto);
  const productosCriticos = calcularCriticos(inventariables, metricasPorProducto, ventanaOperativaDias);
  const productosBajoMinimo = calcularBajoMinimo(inventariables);
  const productosAlertaMargen = calcularAlertasMargen(activos, comprasPorProducto, umbralMargenPct);
  const recencia = calcularRecenciaVentas(activos, ventasPorProducto, corteMs);
  const productosCapitalDormido = calcularCapitalDormido(inventariables, recencia, diasCapitalDormido);
  const valorDormidoCentavos = productosCapitalDormido.reduce(
    (suma, producto) => suma + producto.valorDormidoCentavos,
    0,
  );

  const idsCriticos = new Set(productosCriticos.map((producto) => producto.productoId));
  const idsDormidos = new Set(productosCapitalDormido.map((producto) => producto.productoId));
  const idsBajoMinimo = new Set(productosBajoMinimo.map((producto) => producto.productoId));
  const margenPorProducto = new Map(productosAlertaMargen.map((producto) => [producto.productoId, producto]));
  const abcPorProducto = new Map(abc.items.map((item) => [item.productoId, item]));
  const saludCapitalCategorias = calcularSaludCapitalCategorias(
    inventariables,
    idsCriticos,
    idsDormidos,
    valorTotalCentavos,
    valorDormidoCentavos,
  );
  const atencionInmediata = calcularAtencionInmediata(activos, {
    metricasPorProducto,
    ventanaOperativaDias,
    idsCriticos,
    idsBajoMinimo,
    margenPorProducto,
    idsDormidos,
    abcPorProducto,
    diasSinVentaPorProducto: recencia.diasSinVentaPorProducto,
  });

  const costoReposicionCentavos = productosBajoMinimo.reduce(
    (suma, producto) => suma + producto.costoReposicionCentavos,
    0,
  );
  const negativosCriticos = productosCriticos.filter((producto) => producto.negativo).length;

  return {
    fechaCorte: corte,
    parametros: {
      umbralMargenPct,
      diasCapitalDormido,
      diasAbc,
      ventanaOperativaDias,
    },
    resumen: {
      valorTotalCentavos,
      totalSkusActivos: inventariables.length,
      totalNegativos,
    },
    kpis: {
      criticos: {
        cantidadSkus: productosCriticos.length,
        negativos: negativosCriticos,
        tieneNegativos: negativosCriticos > 0,
        productos: productosCriticos,
      },
      bajoMinimo: {
        cantidadSkus: productosBajoMinimo.length,
        costoReposicionCentavos,
        productos: productosBajoMinimo,
      },
      alertasMargen: {
        cantidadSkus: productosAlertaMargen.length,
        productos: productosAlertaMargen,
      },
      capitalDormido: {
        cantidadSkus: productosCapitalDormido.length,
        valorDormidoCentavos,
        porcentajeInventario: porcentaje(valorDormidoCentavos, valorTotalCentavos),
        productos: productosCapitalDormido,
      },
    },
    ventanas,
    saludCapitalCategorias,
    abc,
    atencionInmediata,
  };
}
